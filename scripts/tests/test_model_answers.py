import importlib.util
import tempfile
import unittest
from pathlib import Path

SPEC = importlib.util.spec_from_file_location('build_model_answers', Path(__file__).resolve().parents[1] / 'build-model-answers.py')
answers_module = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(answers_module)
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


if __name__ == '__main__':
    unittest.main()
