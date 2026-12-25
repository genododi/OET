import importlib.util
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

SPEC = importlib.util.spec_from_file_location('build_model_answers', Path(__file__).resolve().parents[1] / 'build-model-answers.py')
answers_module = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(answers_module)
CRITERIA_SPEC = importlib.util.spec_from_file_location('answer_criteria', Path(__file__).resolve().parents[1] / 'answer_criteria.py')
criteria = importlib.util.module_from_spec(CRITERIA_SPEC)
CRITERIA_SPEC.loader.exec_module(criteria)
CONTENT = Path(__file__).resolve().parents[2] / 'content/model-answers'
SHA = 'd4fb0462' + 'a' * 56
OTHER = 'b2a4a76c' + 'b' * 56


class ModelAnswerTests(unittest.TestCase):
    def parse(self, text):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'cards.txt'
            path.write_text(text, encoding='utf-8')
            return answers_module.parse(path, {SHA, OTHER})

    def test_page_links_and_letters(self):
        answers, by_sha = self.parse('=== growth\ntitle: Tall child\nshas: d4fb0462@49 d4fb0462@51-52\nD: Hello\n'
                                     '=== referral\nkind: letter\ntitle: Referral\nshas: b2a4a76c\nL: Dear Dr Smith,\nL: Re: Mr Brown\n')
        self.assertEqual(answers['growth']['pages'], {SHA: [49, 51, 52]})
        self.assertEqual(by_sha, {SHA: ['growth'], OTHER: ['referral']})
        self.assertEqual(answers['referral']['kind'], 'letter')
        self.assertEqual(answers['referral']['letter'], ['Dear Dr Smith,', 'Re: Mr Brown'])

    def test_a_letter_can_belong_to_a_writing_test_without_a_published_file(self):
        answers, by_sha = self.parse('=== hall\nkind: letter\ntitle: Hall\ntests: official:1\nkept: Her symptoms.\nleft: Her tonsillectomy.\nL: Dear Dr Roberts,\n')
        self.assertEqual((answers['hall']['kept'], answers['hall']['left']), ('Her symptoms.', 'Her tonsillectomy.'))
        self.assertEqual(by_sha, {})
        tests, missing = answers_module.link_tests(answers, by_sha, [], ['official:1', 'official:2'])
        self.assertEqual(tests, {'official:1': ['hall']})
        self.assertEqual(missing, ['official:2'])

    def test_collection_tests_find_their_letter_by_book_page(self):
        answers, by_sha = self.parse('=== one\nkind: letter\ntitle: One\nshas: d4fb0462@3-5\nL: Dear Dr A,\n'
                                     '=== two\nkind: letter\ntitle: Two\nshas: d4fb0462@6-8\nL: Dear Dr B,\n')
        entries = [{'id': f'writing-{n}', 'skill': 'writing', 'sourceSha256': SHA, 'startPage': first, 'endPage': last} for n, first, last in ((1, 3, 5), (2, 6, 9), (3, 10, 11))]
        tests, missing = answers_module.link_tests(answers, by_sha, entries, [])
        self.assertEqual(tests, {'benchmark:writing-1': ['one'], 'benchmark:writing-2': ['two']})
        self.assertEqual(missing, ['benchmark:writing-3'])

    def test_links_must_name_one_published_file(self):
        with self.assertRaises(SystemExit):
            self.parse('=== x\ntitle: X\nshas: ffffffff\n')

    def test_role_player_and_candidate_cards_count_but_listening_and_letters_do_not(self):
        self.assertTrue(answers_module.is_card('CANDIDATE CARD NO. 6 MEDICINE SETTING Medical Clinic'))
        self.assertTrue(answers_module.is_card('ROLEPLAYER CARD NO. 3 MEDICINE SETTING Suburban Clinic PATIENT You are elderly TASK'))
        self.assertFalse(answers_module.is_card('LISTENING SUB-TEST CANDIDATE NUMBER'))
        self.assertFalse(answers_module.is_card('Dr Smith ... setting ... task ... patient. Yours sincerely'))

    def test_case_notes_count_even_with_a_sample_letter_or_unreadable_photo(self):
        self.assertTrue(answers_module.CASE_TASK.search('Case Notes: Mr X\nPlan\nWriting Task\nWrite a letter\nYours sincerely'))
        self.assertFalse(answers_module.CASE_TASK.search('Dear Dr X, thank you. Yours sincerely'))
        for name in ('notes 1.jpeg', 'Case notes 2.jpeg', 'notes.pdf', 'letter & case notes.pdf'):
            self.assertTrue(answers_module.NOTES_FILE.search(name), name)
        for name in ('letter 1.jpeg', 'correction.jpeg', 'denoted.pdf'):
            self.assertFalse(answers_module.NOTES_FILE.search(name), name)

    def test_speaking_cards_in_a_guide_are_pending_until_each_page_is_answered(self):
        card = 'Setting: Suburban Clinic Doctor: Your patient has asthma. Task: Explain the diagnosis to the patient.'
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            (root / 'public').mkdir()
            (root / 'public/text.json').write_text(json.dumps({'pages': [{'number': 1, 'text': card}, {'number': 2, 'text': card}]}))
            recent, catalog = root / 'recent.json', root / 'catalog.json'
            recent.write_text(json.dumps({'files': [{'sha256': SHA, 'sources': [{'kind': 'telegram'}]}]}))
            catalog.write_text(json.dumps({'files': [{'sha256': SHA, 'filename': "Speaking tasks Doctor's guide.pdf", 'format': 'pdf',
                                                      'skills': ['speaking'], 'textPath': 'text.json'}]}))
            with patch.multiple(answers_module, ROOT=root, RECENT=recent, CATALOG=catalog):
                pending = answers_module.pending_cards({SHA}, {'asthma': {'pages': {SHA: [1]}}}, {SHA: ['asthma']})
        self.assertEqual([page['page'] for page in pending[0]['pages']], [2])

    def test_writing_tasks_are_found_in_any_file_type_with_their_printed_letter(self):
        notes = 'Case Notes: Mr Brown\nWriting Task\nUsing the information in the case notes, write a letter of referral to Dr Smith.'
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            (root / 'public').mkdir()
            files = []
            for index, (form, pages) in enumerate({'pdf': [notes, 'Dear Dr Smith,\nRe: Mr Brown', 'Thank you.\nYours sincerely'], 'jpeg': [notes], 'docx': [notes],
                                                   'png': ['Vocabulary list'], 'mp4': [notes]}.items()):
                name = f'{index}.json'
                (root / 'public' / name).write_text(json.dumps({'pages': [{'number': n, 'text': text} for n, text in enumerate(pages, 1)]}))
                files.append({'sha256': form, 'format': form, 'textPath': name})
            nursing = 'Occupational English Test WRITING SUB-TEST: NURSING ' + notes
            (root / 'public/n.json').write_text(json.dumps({'text': nursing}))
            files.append({'sha256': 'nursing', 'format': 'pdf', 'textPath': 'n.json'})
            with patch.multiple(answers_module, ROOT=root):
                tasks = answers_module.writing_tasks(files, {}, {})
        self.assertEqual(tasks, {'docx': {'pages': 1}, 'jpeg': {'pages': 1}, 'nursing': {'pages': 1, 'otherProfession': True},
                                 'pdf': {'pages': 3, 'letters': [2, 3]}})

    def test_files_without_a_letter_say_whether_they_are_nursing_tasks_or_guides(self):
        notes = 'Read the case notes. Notes: Mr Brown. Using the information in the case notes, write a letter to Dr Smith.'
        texts = {'spaced': 'WRITING SUB-TEST:              NURSING ' + notes, 'numbered': 'WRITING TEST 5-NURSING ' + notes, 'named': 'You are Joanna Andrews, a senior nurse at the clinic. ' + notes,
                 'folder': notes, 'listed': notes, 'guide': notes, 'medicine': 'WRITING SUB-TEST: MEDICINE ' + notes + ' Plan: blood test. Nurse to visit.', 'unknown': notes,
                 'drafted': 'WRITING SUB-TEST: NURSING ' + notes}
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            (root / 'public').mkdir()
            files = []
            for name, text in texts.items():
                (root / 'public' / f'{name}.json').write_text(json.dumps({'text': text}))
                files.append({'sha256': name, 'format': 'pdf', 'textPath': f'{name}.json', 'relativePath': f"{'Case notes(Nurse)' if name == 'folder' else 'Writing'}/{name}.pdf"})
            with patch.multiple(answers_module, ROOT=root):
                tasks = answers_module.writing_tasks(files, {'drafted': ['one']}, {'one': {'kind': 'letter'}},
                                                     {'otherProfession': ['listed', 'drafted'], 'guide': ['guide']})
        self.assertEqual({name for name, task in tasks.items() if task.get('otherProfession')}, {'spaced', 'numbered', 'named', 'folder', 'listed'})
        self.assertEqual({name for name, task in tasks.items() if task.get('guide')}, {'guide'})

    def test_one_drafted_letter_reaches_every_copy_of_its_case_but_not_a_namesake(self):
        case = ('Read the case notes. Patient: Mr David Taylor. Landscape gardener, twisted knee playing tennis, swelling, medial cartilage damaged. '
                'Write to Dr James Brown, orthopaedic surgeon.')
        gout = 'Read the case notes. Patient: Mr David Taylor. Colchicine for gout of the toe, still painful. Write to Dr Malcolm Still, rheumatologist.'
        filler = 'Read the case notes. Patient: Ms Other Person. Nothing in common.'
        answers = {'knee': {'id': 'knee', 'kind': 'letter', 'pages': {}, 'letter': [
            'Dear Dr Brown,', 'Re: Mr David Taylor, aged 38', 'He is a landscape gardener who twisted his knee while playing tennis. The medial cartilage is damaged.', 'Yours sincerely,']}}
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            (root / 'public').mkdir()
            files = []
            for name, form, pages in (('photo', 'jpg', [case]), ('word', 'docx', [case]), ('gout', 'pdf', [gout]), ('book', 'pdf', [filler] * 4 + [case, 'Dear Dr Brown'] + [filler] * 4)):
                (root / 'public' / f'{name}.json').write_text(json.dumps({'pages': [{'number': n, 'text': text} for n, text in enumerate(pages, 1)]}))
                files.append({'sha256': name, 'format': form, 'textPath': f'{name}.json'})
            with patch.multiple(answers_module, ROOT=root):
                by_sha = {}
                answers_module.link_same_cases(files, answers, by_sha)
        self.assertEqual(by_sha, {'photo': ['knee'], 'word': ['knee'], 'book': ['knee']})
        self.assertEqual(answers['knee']['pages'], {'book': [5, 6]})


class AnswerCriteriaTests(unittest.TestCase):
    def blocks(self, *roles):
        for path in sorted(CONTENT.glob('*.txt')):
            for block in path.read_text(encoding='utf-8').split('\n=== '):
                lines = [line for line in block.splitlines() if line[:3] in roles]
                if lines:
                    yield block.removeprefix('=== ').split()[0], lines

    def test_every_speaking_answer_meets_the_official_criteria(self):
        gaps = {name: found for name, turns in self.blocks('D: ', 'P: ') if (found := criteria.speaking_gaps(turns))}
        self.assertEqual(gaps, {}, f'{len(gaps)} speaking answers fall short')

    def test_every_letter_meets_the_official_criteria(self):
        gaps = {name: found for name, lines in self.blocks('L: ') if (found := criteria.letter_gaps([line[3:] for line in lines]))}
        self.assertEqual(gaps, {}, f'{len(gaps)} letters fall short')

    def test_a_brief_or_rushed_consultation_is_reported(self):
        gaps = criteria.speaking_gaps(['D: Take these tablets.', 'P: Why?', 'D: Where does it hurt? Is it sharp?', 'D: Rest at home.'])
        self.assertIn('introduces the doctor', gaps)
        self.assertIn('checks understanding', gaps)
        self.assertIn('only 14 words', gaps)
        self.assertIn('one speaker twice in a row', gaps)
        self.assertIn('more than one question at once: Where does it hurt? Is it sharp?', gaps)

    def test_a_short_or_judgemental_letter_without_a_request_is_reported(self):
        self.assertEqual(criteria.letter_gaps(['Dear Dr Smith,', 'Re: Mr Brown', 'He is non-compliant with treatment.', 'Yours sincerely,', 'Doctor']),
                         ['5 words, not about 180–200', 'no clear request', 'judgemental wording: non-compliant'])


if __name__ == '__main__':
    unittest.main()
