"""Check, import, publish and rebuild without touching a learner's running session.

An exclusive local lock prevents overlapping runs. Only generated study data is
committed; an unclean checkout or diverging GitHub source requires review.
"""
import argparse
import datetime
import fcntl
import json
import os
from pathlib import Path
import subprocess
import sys
import time
import signal

ROOT=Path(__file__).resolve().parents[1]
NODE_RUNTIME=Path.home()/'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin'
TRANSCRIPTION_ROOT=Path.home()/'Library/Application Support/OET Study/local-ai/transcription'
os.environ['PATH']=os.pathsep.join([str(NODE_RUNTIME),'/opt/homebrew/bin',str(Path.home()/'.local/bin'),os.environ.get('PATH','')])
os.environ.setdefault('GODEBUG','netdns=cgo')  # the Mac's own DNS lookup survives interruptions better than gh's
os.environ.setdefault('HF_HOME',str(TRANSCRIPTION_ROOT/'models'))
GENERATED=['public/recent-materials.json','public/imported-resources','public/material-practice','public/jahshan-transcripts','public/benchmark/transcripts','src/data/desktopMaterials.generated.json','public/supplied-materials/text','src/data/recordingQuestionMatches.json']

def configure_developer_tools(environment,platform=sys.platform,tools=Path('/Library/Developer/CommandLineTools')):
    # Use the installed standalone tools when a newly selected Xcode has not
    # been configured. Never accept a license or change the system selection.
    if platform=='darwin' and (tools/'usr/bin/git').is_file():
        environment.setdefault('DEVELOPER_DIR',str(tools))

configure_developer_tools(os.environ)

def transcription_command(library,runtime=TRANSCRIPTION_ROOT):
    interpreter=runtime/'venv/bin/python'
    prefix=[str(interpreter)] if interpreter.is_file() else ['uv','run','--offline','--with','mlx-whisper','python']
    return ['env','HF_HUB_OFFLINE=1',*prefix,'scripts/transcribe-materials.py','--library',str(library),'--limit','10','--upgrade-existing']

def installed_app_path(home=Path.home(),environment=os.environ,external=Path('/Volumes/GENODODI/OET Study.app')):
    if environment.get('OET_MAC_APP'):return Path(environment['OET_MAC_APP'])
    try:
        saved=json.loads((home/'Library/Application Support/OET Study/installation.json').read_text())['appPath']
        if isinstance(saved,str) and Path(saved).is_absolute() and saved.endswith('.app'):return Path(saved)
    except (OSError,ValueError,KeyError,TypeError):pass
    return external if external.is_dir() else home/'Applications/OET Study.app'

def run(command,timeout=21600,capture=False):
    process=subprocess.Popen(command,cwd=ROOT,text=True,stdout=subprocess.PIPE if capture else None,start_new_session=True)
    try:output,_=process.communicate(timeout=timeout)
    except BaseException:
        try:os.killpg(process.pid,signal.SIGTERM)
        except ProcessLookupError:pass
        process.wait();raise
    if process.returncode:raise subprocess.CalledProcessError(process.returncode,command,output)
    return output.rstrip('\n') if capture else None

def generated_only(status):
    return all(any(line[3:]==allowed or line[3:].startswith(allowed+'/') for allowed in GENERATED) for line in status.splitlines())

def with_retries(action,attempts=6,wait=time.sleep):
    # Home internet drops for seconds to minutes. Waits grow to about 12 minutes in total.
    for attempt in range(attempts):
        try:return action()
        except (subprocess.TimeoutExpired,subprocess.CalledProcessError) as error:
            if attempt==attempts-1:raise
            print(f'Trying again after: {error}',flush=True);wait(min(300,20*2**attempt))

def run_independently(steps):
    """Run every step even if an earlier one fails; return what went wrong."""
    problems=[]
    for label,action in steps:
        try:action()
        except Exception as error:problems.append(f'{label}: {error}');print(problems[-1],flush=True)
    return problems

def unpushed_generated_commit(root=ROOT):
    """True when an earlier run saved study data but could not send it to GitHub."""
    def git(*arguments):return subprocess.run(['git',*arguments],cwd=root,check=True,capture_output=True,text=True).stdout.strip()
    if not int(git('rev-list','--count','origin/main..HEAD')):return False
    paths=git('diff','--name-only','origin/main','HEAD').splitlines()
    if not all(any(path==allowed or path.startswith(allowed+'/') for allowed in GENERATED) for path in paths):
        raise ValueError('Commits with source changes have not been pushed; they need review before automatic publication.')
    return True

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--source',default='/Volumes/GENODODI/OET');parser.add_argument('--library',default='/Volumes/GENODODI/OET/Mac App/offline-library');parser.add_argument('--check-only',action='store_true');args=parser.parse_args()
    state_root=Path.home()/'Library/Application Support/OET Study/library-sync';state_root.mkdir(parents=True,exist_ok=True)
    with (state_root/'sync.lock').open('w') as lock:
        try:fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        except BlockingIOError:print('A study-library update is already running.');return
        os.environ['OET_LIBRARY_SYNC_LOCK_PID']=str(os.getpid())
        state={'checkedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'source':args.source,'status':'checking'}
        def save(**changes):
            state.update(changes);temporary=state_root/'status.tmp';temporary.write_text(json.dumps(state,ensure_ascii=False,indent=2)+'\n');temporary.replace(state_root/'status.json')
        try:
            if not Path(args.source).is_dir():save(status='waiting-for-drive');print('GENODODI is disconnected; existing study data is unchanged.');return
            if run(['git','branch','--show-current'],capture=True)!='main':raise ValueError('Automatic publication requires the main branch; other branch work is preserved.')
            status=run(['git','status','--porcelain'],capture=True)
            if run(['git','diff','--cached','--name-only'],capture=True):raise ValueError('The Git index contains staged work; automatic sync will not commit it.')
            if status and not generated_only(status):save(status='waiting-for-source-review');raise ValueError('The project has outstanding source changes. Finish or preserve them before automatic publication.')
            head=run(['git','rev-parse','HEAD'],capture=True)
            remote=with_retries(lambda:run(['git','ls-remote','--exit-code','origin','refs/heads/main'],capture=True,timeout=60)).split()[0]
            if head!=remote:
                if status:raise ValueError('GitHub source changed while generated updates are pending; review is needed.')
                with_retries(lambda:run(['git','fetch','origin','main'],timeout=300));run(['git','merge','--ff-only','origin/main']);head=run(['git','rev-parse','HEAD'],capture=True)
                if unpushed_generated_commit():with_retries(lambda:run(['git','push','origin','main'],timeout=300))
            save(status='source-checked',gitCommit=head)
            if args.check_only:
                run(['npm','run','desktop:check'],timeout=2400);save(status='verified');return
            run([sys.executable,'scripts/import-offline-library.py','--source',args.source,'--output',args.library])
            run([sys.executable,'scripts/expand-study-archives.py','--library',args.library,'--destination',str(Path(args.source)/'Imported Archives')])
            run([sys.executable,'scripts/refresh-supplied-formats.py'])
            run([sys.executable,'scripts/import-offline-library.py','--source',args.source,'--output',args.library])
            save(status='recognising-source-pages')
            run([sys.executable,'scripts/recognize-material-pages.py','--library',args.library,'--limit','250'])
            save(status='publishing-originals')
            run([sys.executable,'scripts/publish-offline-library.py','--library',args.library,'--workers','1','--apply'])
            run([sys.executable,'scripts/build-material-practice.py','--library',args.library])
            matcher=TRANSCRIPTION_ROOT/'venv/bin/python'
            if matcher.is_file():
                run([str(matcher),'scripts/verify-recording-question-links.py','--library',args.library,'--apply'])
                run([sys.executable,'scripts/build-material-practice.py','--library',args.library])
            run([sys.executable,'scripts/build-recent-materials.py','--library',args.library])
            # Re-link drafted model answers and list new Telegram cards/tasks that still need one.
            answers=json.loads(run([sys.executable,'scripts/build-model-answers.py','--pending',str(state_root/'model-answers-pending.json')],capture=True).splitlines()[-1])
            save(modelAnswers=answers.get('modelAnswers'),pendingModelAnswers=answers.get('pendingCards'),pendingModelAnswerFiles=answers.get('pendingFiles'))
            run(['node','scripts/verify-material-practice.mjs'])
            run(['node','scripts/verify-imported-resources.mjs'])
            changed=run(['git','status','--porcelain'],capture=True)
            # Refuse unrelated concurrent edits even when this run started clean.
            for line in changed.splitlines():
                path=line[3:]
                if not any(path==allowed or path.startswith(allowed+'/') for allowed in GENERATED):raise ValueError('Other source work appeared during sync; generated files were preserved without committing it.')
            if changed:
                # Interface tests can exceed their usual five seconds while this Mac is busy.
                save(status='testing');with_retries(lambda:run(['npm','run','test:unit','--','--maxWorkers=2','--testTimeout=30000'],timeout=2400),attempts=2,wait=lambda seconds:None)
                run(['git','add','--',*GENERATED]);run(['git','commit','-m','Update supplied OET practice resources and source-matched transcripts']);save(status='sending-to-github');with_retries(lambda:run(['git','push','origin','main'],timeout=300))
            current=run(['git','rev-parse','HEAD'],capture=True)
            try:installed=json.loads((installed_app_path()/'Contents/Resources/build-info.json').read_text())
            except (OSError,ValueError):installed={}
            rebuild=bool(changed) or installed.get('gitCommit')!=current
            def update_mac_app():
                if rebuild:
                    save(status='building-mac-app',gitCommit=current);run(['npm','run','desktop:build'])
                    run(['env','OET_SMOKE_EXECUTABLE='+str(installed_app_path()/'Contents/MacOS/OET Study'),'OET_SMOKE_LIBRARY=1','node','scripts/verify-macos-app.mjs'])
                run(['npm','run','desktop:check'],timeout=2400)
            def confirm_website():
                # The workflow remains responsible for publishing only verified web assets.
                save(status='confirming-website',gitCommit=current)
                def workflow_runs():return json.loads(run(['gh','run','list','--workflow','deploy.yml','--commit',current,'--limit','1','--json','databaseId,status,conclusion'],capture=True,timeout=60))
                runs=[]
                for attempt in range(4):
                    runs=with_retries(workflow_runs)
                    if runs:break
                    time.sleep(10)
                if not runs:raise ValueError('No GitHub Pages verification run was found for the published commit.')
                with_retries(lambda:run(['gh','run','watch',str(runs[0]['databaseId']),'--exit-status','--interval','30'],timeout=7200))
                run([sys.executable,'scripts/verify-live-materials.py'],timeout=1200)
                save(websiteUpdatedTo=current)
            problems=run_independently([('Mac app',update_mac_app),('Website',confirm_website)])
            if problems:raise RuntimeError(' | '.join(problems))
            save(status='complete',gitCommit=current,updated=bool(changed),reopenApp=rebuild);print(json.dumps(state),flush=True)
            # The slow recording backlog runs last, so it can never hold back new files.
            # Finished transcripts are published with the next update.
            for problem in run_independently([('Recording backlog',lambda:run(transcription_command(args.library),timeout=7200))]):save(backlogNote=problem)
        except Exception as error:
            if not Path(args.source).is_dir():save(status='waiting-for-drive',message='GENODODI was disconnected during the update; it will resume when the drive is back.')
            else:save(status='needs-attention',message=str(error))
            raise

if __name__=='__main__':main()
