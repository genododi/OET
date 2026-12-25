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
            (work/'public/recent-materials.json').write_text('{"new":1}');git('commit','-am','study data')
            self.assertTrue(sync['unpushed_generated_commit'](work))
            (work/'app.ts').write_text('code');git('add','.');git('commit','-m','source')
            with self.assertRaisesRegex(ValueError,'review'):sync['unpushed_generated_commit'](work)

    def test_new_files_are_published_before_the_slow_transcription_backlog(self):
        source=(ROOT/'sync-study-library.py').read_text()
        self.assertLess(source.index("'push','origin','main'"),source.rindex('transcription_command(args.library)'))

if __name__=='__main__':unittest.main()
