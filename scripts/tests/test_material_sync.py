import runpy
import json
import subprocess
import unittest
import tempfile
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
archives=runpy.run_path(str(ROOT/'expand-study-archives.py'))
imports=runpy.run_path(str(ROOT/'import-offline-library.py'))
sync=runpy.run_path(str(ROOT/'sync-study-library.py'))

class LibraryIntegrityTests(unittest.TestCase):
    def test_updates_follow_the_external_app_and_remember_its_location_when_disconnected(self):
        locate=sync['installed_app_path']
        with tempfile.TemporaryDirectory() as folder:
            home=Path(folder);external=home/'drive/OET Study.app'
            external.mkdir(parents=True)
            self.assertEqual(locate(home,{},external),external)
            receipt=home/'Library/Application Support/OET Study/installation.json'
            receipt.parent.mkdir(parents=True)
            receipt.write_text(json.dumps({'appPath':str(external)}))
            external.rmdir()
            self.assertEqual(locate(home,{},external),external)
            self.assertEqual(locate(home,{'OET_MAC_APP':'/chosen/OET Study.app'},external),Path('/chosen/OET Study.app'))

    def test_transcription_prefers_persistent_runtime_and_stays_offline(self):
        command=sync['transcription_command']
        with tempfile.TemporaryDirectory() as folder:
            runtime=Path(folder)
            fallback=command('/library',runtime)
            self.assertEqual(fallback[:3],['env','HF_HUB_OFFLINE=1','uv'])
            self.assertIn('--offline',fallback)
            interpreter=runtime/'venv/bin/python'
            interpreter.parent.mkdir(parents=True)
            interpreter.touch()
            installed=command('/library',runtime)
            self.assertEqual(installed[:3],['env','HF_HUB_OFFLINE=1',str(interpreter)])
            self.assertNotIn('uv',installed)
            self.assertIn('--upgrade-existing',installed)

    def test_updates_use_installed_tools_without_replacing_an_explicit_selection(self):
        configure=sync['configure_developer_tools']
        with tempfile.TemporaryDirectory() as folder:
            tools=Path(folder)
            (tools/'usr/bin').mkdir(parents=True)
            (tools/'usr/bin/git').touch()
            environment={}
            configure(environment,'darwin',tools)
            self.assertEqual(environment['DEVELOPER_DIR'],str(tools))
            environment={'DEVELOPER_DIR':'/selected/tools'}
            configure(environment,'darwin',tools)
            self.assertEqual(environment['DEVELOPER_DIR'],'/selected/tools')
            environment={}
            configure(environment,'linux',tools)
            self.assertEqual(environment,{})

    def test_archive_paths_cannot_escape_or_follow_links(self):
        safe=archives['safe_entry']
        self.assertTrue(safe({'XADFileName':'Test 1/questions.pdf','XADFileSize':100}))
        for name in ['../outside.pdf','/outside.pdf','Test/../../outside.pdf','Test/.private.pdf']:
            self.assertFalse(safe({'XADFileName':name,'XADFileSize':100}))
        self.assertFalse(safe({'XADFileName':'questions.pdf','XADFileSize':100,'XADIsLink':True}))
        self.assertFalse(safe({'XADFileName':'questions.pdf','XADFileSize':3*1024**3}))

    def test_repository_metadata_is_not_published_as_study_material(self):
        excluded=imports['excluded_source']
        for path in ['src/data/settings.json','Mac App/profiles/answers.json','README.md','Imported Archives/Test/.oet-archive-import.json']:
            self.assertTrue(excluded(path))
        for path in ['Telegram Inbox/reading.pdf','AMR/clinical notes.docx','Notes/lesson.html']:
            self.assertFalse(excluded(path))

    def test_automatic_commit_cannot_include_unrelated_edits(self):
        generated=sync['generated_only']
        self.assertTrue(generated(' M public/material-practice/index.json\n?? public/imported-resources/text/new.json'))
        self.assertTrue(generated(' M public/jahshan-transcripts/exact-track.json\n M public/benchmark/transcripts/listening-1.json'))
        self.assertFalse(generated(' M src/pages/MaterialsPage.tsx'))
        self.assertFalse(generated(' M public/material-practice-other/private.txt'))
        self.assertFalse(generated(' M public/material-practice/index.json\n M package.json'))

class ReliablePublicationTests(unittest.TestCase):
    """The daily job must survive a dropped connection, a slow Mac or a removed drive."""

    def test_a_dropped_github_connection_is_tried_again(self):
        attempts=[];pauses=[]
        def flaky():
            attempts.append(1)
            if len(attempts)<3:raise subprocess.TimeoutExpired('git ls-remote',60)
            return 'main'
        self.assertEqual(sync['with_retries'](flaky,wait=pauses.append),'main')
        self.assertEqual(len(attempts),3)
        self.assertEqual(len(pauses),2)

    def test_a_lasting_github_failure_is_still_reported(self):
        def offline():raise subprocess.CalledProcessError(128,'git push')
        with self.assertRaises(subprocess.CalledProcessError):sync['with_retries'](offline,attempts=3,wait=lambda seconds:None)

    def test_a_mac_app_failure_does_not_stop_the_website_check(self):
        done=[]
        def broken():raise ValueError('codesign timed out')
        problems=sync['run_independently']([('Mac app',broken),('Website',lambda:done.append('website'))])
        self.assertEqual(done,['website'])
        self.assertEqual(problems,['Mac app: codesign timed out'])

    def test_an_interrupted_push_is_finished_only_for_generated_study_data(self):
        with tempfile.TemporaryDirectory() as folder:
            origin=Path(folder)/'origin.git';work=Path(folder)/'work'
            def git(*arguments,cwd=work):return subprocess.run(['git',*arguments],cwd=cwd,check=True,capture_output=True,text=True).stdout.strip()
            subprocess.run(['git','init','--bare','-b','main',str(origin)],check=True,capture_output=True)
            subprocess.run(['git','clone',str(origin),str(work)],check=True,capture_output=True)
            git('config','user.email','test@example.com');git('config','user.name','Test');git('checkout','-B','main')
            (work/'public').mkdir();(work/'public/recent-materials.json').write_text('{}');git('add','.');git('commit','-m','start');git('push','origin','main')
            self.assertFalse(sync['unpushed_generated_commit'](work))
            self.assertFalse(sync['work_waiting']({},'',work))
            (work/'public/recent-materials.json').write_text('{"new":1}');git('commit','-am','study data')
            self.assertTrue(sync['unpushed_generated_commit'](work))
            self.assertTrue(sync['work_waiting']({},'',work))  # sent without the drive too
            (work/'app.ts').write_text('code');git('add','.');git('commit','-m','source')
            with self.assertRaisesRegex(ValueError,'review'):sync['unpushed_generated_commit'](work)

    def test_new_files_are_published_before_the_slow_transcription_backlog(self):
        source=(ROOT/'sync-study-library.py').read_text()
        self.assertLess(source.index("'push','origin','main'"),source.rindex('transcription_command(args.library)'))

class WithoutTheDriveTests(unittest.TestCase):
    """New files must reach the app while GENODODI is unplugged, without touching published ones."""

    def row(self,sha,batch=None,size=10):
        path=f'offline-library/files/{sha}.pdf' if batch is None else f'https://github.com/genododi/OET/releases/download/genododi-library-2026-10-19{"" if batch==1 else f"-{batch}"}/{sha}.pdf'
        return {'sha256':sha,'id':'offline-'+sha,'bytes':size,'assetPath':path}

    def test_a_library_of_new_files_keeps_everything_already_published(self):
        plan=runpy.run_path(str(ROOT/'release_batches.py'))['plan']
        previous=[self.row('a',1),self.row('b',1),self.row('c',2)];new={'d':self.row('d'),'e':self.row('e',size=5)}
        batches,kept=plan(new,previous,keep_published=True,limit=2)
        self.assertEqual(list(kept),['a','b','c'])
        self.assertEqual([(number,[row['sha256'] for row in rows]) for number,rows in batches],[(2,['e']),(3,['d'])])
        batches,kept=plan({'a':self.row('a'),'d':self.row('d')},previous,limit=2)
        self.assertEqual((list(kept),[(number,[row['sha256'] for row in rows]) for number,rows in batches]),(['a'],[(1,['a','d'])]))

    def test_only_new_files_wait_and_a_finished_one_is_not_repeated(self):
        with tempfile.TemporaryDirectory() as folder:
            day=Path(folder)/'Telegram Inbox/Group/2026-12-30';day.mkdir(parents=True)
            for name in ['new.pdf','old.pdf','odd.pdf','.hidden.pdf','loading.pdf.part']:(day/name).write_text(name)
            sha=sync['file_sha']
            waiting=sync['waiting_files'](Path(folder),{sha(day/'old.pdf')},{sha(day/'odd.pdf')})
            self.assertEqual([path.name for path in waiting.values()],['new.pdf'])
            self.assertEqual(sync['waiting_files'](Path(folder)/'missing',set(),set()),{})

    def test_files_move_to_the_drive_without_replacing_a_different_original(self):
        with tempfile.TemporaryDirectory() as folder:
            local=Path(folder)/'mac';drive=Path(folder)/'drive'
            for root,text in [(local,'new'),(drive,'other')]:
                (root/'Telegram Inbox').mkdir(parents=True);(root/'Telegram Inbox/test.pdf').write_text(text)
            (local/'Telegram Inbox/fresh.pdf').write_text('fresh')
            self.assertEqual(sync['move_to_drive'](local,drive),2)
            self.assertEqual(sorted(path.read_text() for path in (drive/'Telegram Inbox').iterdir()),['fresh','new','other'])
            self.assertEqual(sync['study_files'](local),[])

    def test_published_sheets_and_recording_matches_stay_as_they_are(self):
        keep=runpy.run_path(str(ROOT/'build-material-practice.py'))['keep_existing']
        index,report=keep({'a':1},{'version':1,'files':[{'sha256':'a','matchedQuestions':6}]},{'a':2,'b':3},{'version':1,'files':[{'sha256':'a','matchedQuestions':0},{'sha256':'b','matchedQuestions':0}]})
        self.assertEqual(index,{'a':1,'b':3})
        self.assertEqual([(row['sha256'],row['matchedQuestions']) for row in report['files']],[('a',6),('b',0)])

if __name__=='__main__':unittest.main()
