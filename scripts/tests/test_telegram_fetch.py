import asyncio, datetime, importlib.util, tempfile, unittest
from pathlib import Path
from types import SimpleNamespace as Box
SPEC=importlib.util.spec_from_file_location('fetch_telegram',Path(__file__).resolve().parents[1]/'fetch-telegram-files.py');M=importlib.util.module_from_spec(SPEC);SPEC.loader.exec_module(M)
DAY=datetime.datetime(2026,12,30,8,tzinfo=datetime.timezone.utc)

def message(name,size=4,days=0,**more):return Box(id=more.pop('id',1),date=DAY-datetime.timedelta(days=days),file=Box(name=name,size=size),text='private words',**more)
class Client:
    def __init__(self,chats):self.chats=chats;self.fetched=[]
    async def iter_dialogs(self):
        for title,_,kind in self.chats:yield Box(entity=Box(title=title,noforwards=kind=='protected'),is_group=kind!='person',is_channel=False)
    async def iter_messages(self,chat):
        for title,messages,_ in self.chats:
            if title==chat.title:
                for item in messages:yield item
    async def download_media(self,item,file):self.fetched.append(item.file.name);Path(file).write_bytes(getattr(item,'data',None) or b'x'*getattr(item,'arrives',item.file.size))

class TelegramFetchTests(unittest.TestCase):
    def collect(self,chats,known=(),wanted=('OET one',)):
        folder=tempfile.TemporaryDirectory();self.addCleanup(folder.cleanup);client=Client(chats);root=Path(folder.name)
        result=asyncio.run(M.collect(client,root,set(known),DAY-datetime.timedelta(days=3),wanted))
        return result,sorted(str(path.relative_to(root)) for path in root.rglob('*') if path.is_file()),client.fetched
    def test_new_documents_are_saved_by_group_and_day(self):
        result,files,_=self.collect([('OET one 🌸',[message('Reading.docx'),message('Part C.mp3',days=1),message('Old.pdf',days=9)],'group')])
        self.assertEqual(result,(2,{},[]));self.assertEqual(files,['Telegram Inbox/OET one 🌸/2026-12-29/Part C.mp3','Telegram Inbox/OET one 🌸/2026-12-30/Reading.docx'])
    def test_published_files_are_not_fetched_again(self):
        _,_,fetched=self.collect([('OET one',[message('Reading.docx')],'group')],{('Reading.docx',4)});self.assertEqual(fetched,[])
    def test_other_chats_and_people_are_never_opened(self):
        result,_,fetched=self.collect([('Family',[message('Reading.docx')],'group'),('OET one',[message('Reading.docx')],'person')])
        self.assertEqual(fetched,[]);self.assertEqual(result[2],['OET one: not found in this Telegram account'])
    def test_two_groups_with_one_name_are_not_guessed(self):
        result,_,fetched=self.collect([('OET one',[message('a.pdf')],'group'),('OET One!',[message('b.pdf')],'group')]);self.assertEqual(fetched,[]);self.assertIn('more than one',result[2][0])
    def test_protected_and_personal_files_are_only_counted(self):
        items=[message('x.docx',noforwards=True),message(None,photo=1,noforwards=True),message('v.ogg',voice=1),message('clip.mp4',video=1),message('tool.exe'),message('Books.zip'),message('My passport.pdf'),message('big.pdf',size=M.LARGEST+1),message('Question bank.docx')]
        result,files,_=self.collect([('OET one',items,'group')])
        self.assertEqual(result[0],1);self.assertEqual(sum(result[1].values()),8);self.assertTrue(files[0].endswith('Question bank.docx'))
        self.assertEqual(self.collect([('OET one',[message('x.docx')],'protected')])[2],[])
    def test_a_short_download_is_dropped_for_the_next_check(self):
        result,files,_=self.collect([('OET one',[message('a.docx',arrives=2)],'group')]);self.assertEqual((result[0],files),(0,[]));self.assertTrue(result[2])
    def test_photos_are_named_read_and_kept_only_when_they_hold_study_text(self):
        picture=b'\xff\xd8page\xff\xd9';read=[]
        def problem(path):read.append(path.name);return 'photo without readable text' if path.name.endswith('_8.jpg') else None
        real=M.content_problem;M.content_problem=problem;self.addCleanup(setattr,M,'content_problem',real)
        items=[message(None,photo=1,id=7,data=picture,size=999),message(None,photo=1,id=8,data=picture),message(None,photo=1,id=9,data=picture[:-2])]
        result,files,_=self.collect([('OET one',items,'group')])
        self.assertEqual(files,['Telegram Inbox/OET one/2026-12-30/photo_2026-12-30_7.jpg'])
        self.assertEqual(result[:2],(1,{'photo without readable text':1}));self.assertEqual(len(result[2]),1);self.assertEqual(len(read),2)
        self.assertEqual(self.collect([('OET one',items[:1],'group')],{('photo_2026-12-30_7.jpg',len(picture))})[0][0],0)
    def test_photo_text(self):
        card='ROLEPLAYER CARD NO 2 NURSE Setting Community Clinic You are a 45 year old patient who has recently been diagnosed with asthma and feels worried'
        self.assertIsNone(M.photo_problem(card))
        self.assertIsNone(M.photo_problem('Reading test 5 Part B A-1 A-2 B-3 B-4 C-5 A-6 Part C A-7'))
        self.assertEqual(M.photo_problem('Good morning everyone'),'photo without readable text')
        for text in ('Statement of Results',card+' Your OET result is ready','Listening 380 Reading: 400 Writing 350 Speaking 370','Passport No A1234567'):self.assertEqual(M.photo_problem(text),'may be personal')
    def test_names_stay_inside_the_folder(self):
        for name in ('../../x.pdf','a/b.pdf','..','.hidden.pdf','n'*400+'.pdf'):
            safe=M.safe_name(name);self.assertNotIn('/',safe);self.assertFalse(safe.startswith('.'));self.assertLessEqual(len(safe.encode()),150)
        self.assertTrue(M.safe_name('n'*400+'.pdf').endswith('.pdf'))
    def test_case_notes_are_not_mistaken_for_personal_papers(self):
        self.assertIsNone(M.PERSONAL_TEXT.search('Patient: Ann Low. Date of birth: 12/03/1960. Not mobile. Statement of Results explained.'))
        self.assertTrue(M.PERSONAL_TEXT.search('Statement of Results\nCandidate number: 123456'))
if __name__=='__main__':unittest.main()
