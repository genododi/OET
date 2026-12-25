"""What OET's published criteria expect of every model answer, as far as wording can show it.

Speaking: clinical communication indicators (relationship, patient's perspective, structure, gathering and giving
information) plus the length of a five-minute role-play. Writing: length, a clear request and a non-judgemental tone.
"""
import re

SPEAKING = {
    'introduces the doctor': [r"\b(I'm|it's|this is) (Dr|Doctor)\b", r"\bDr Ahmed (here|speaking)\b"],
    'shows empathy': [r"I can (hear|see|tell|understand)", r"I (completely |do )?(understand|appreciate|recognise)", r"I know (it|this|that|how|you)",
                      r"must (be|have been|make|spoil|wear)", r"(I'm|I am) (so |very |really )?sorry", r"\bunderstandable\b", r"(natural|common) (worry|fear|to|after|concern|feeling)",
                      r"sounds? (\w+ ){0,3}(painful|frightening|exhausting|horrible|uncomfortable|unpleasant|distressing|stressful|tiring|miserable|lonely|hard)", r"poor (little )?(thing|girl|boy)"],
    "explores the patient's concerns": [r"\b(worr(y|ying|ies|ied)|fright\w+|fears?|afraid|anxious|scared|upsetting|shock|disheartening|frustrat\w+|disappointing)\b",
                                        r"on your mind", r"concern(s|ed|ing)?\b", r"how do you feel", r"hop(ing|ed)\b", r"(hardest|bother|trouble|nervous|puts you off)[^.?]*\?", r"what (would you like|matters most)", r"now I see why"],
    'asks what the patient already knows': [r"\bwhat\b[^.?]*\b(know|understand|understood|told|tell|heard|read|expect|remember|said|say|think|thought|tried|seen|noticed|mean|explain(ed)?)\b[^.?]*\?",
                                            r"(do you know|how much do you know|have you (ever )?(heard|had|come across|seen))[^.?]*\?", r"\bwhat (do|did|had|have) you\b[^.?]*\?",
                                            r"what's your understanding", r"familiar (are you )?with", r"(anyone|did they|nurse|doctor)\b.{0,30}(talked|mention|explain|said)[^.]*\?", r"before\?", r"(something|a name|a term) you've"],
    'signposts': [r"\b(I'd like|let me|let's|I'll|could I|can I)\b", r"\bfirst,", r"moving on", r"(two|three|four|a few) (things|parts|approaches|options|signs)", r"before (we|I) "],
    'summarises': [r"summar", r"\brecap", r"go over", r"put(ting)? (this|that|it all) together", r"in short", r"the plan is", r"let me (just )?(check|make sure|run through|repeat)",
                   r"to (make sure|check) I", r"have I (got|understood|missed)", r"I('ve| have) (got )?(it|this|that) (right|clear)", r"if I've understood", r"check I"],
    'checks understanding': [r"\b(what|which|when|how|who|where)\b[^.?]{0,60}\b(will|would|might|did we)\b[^.?]*\?", r"(could|can|would) you (just )?(tell|talk|run|take) (me|us)\b[^.]*\?",
                             r"show me (how|the)", r"in your own words", r"(does|is) (that|this|it|everything)( all)? (make sense|clear)", r"explained (it|this|that|everything|myself) (clearly|properly|well)", r"what's happening this week"],
    'invites further questions': [r"\b(anything|any) (else|other|more|questions|further|part|of that)", r"what (else|other|questions)\b", r"like (me )?to (go over|repeat|ask|know)"],
}
MIN_WORDS, MAX_TURN = 360, 75
JUDGEMENT = re.compile(r"non-?complian\w+|\bpoor compliance|\bfails? to\b|\b(admits|claims|insists|complains)\b that|\brefuses\b|\balcoholic\b|\bdrug addict", re.I)
REQUEST = re.compile(r"grateful|appreciate|I would (like|recommend|suggest)|please|request|could you|thank you for", re.I)


def speaking_gaps(turns):
    """turns: ['D: …', 'P: …'] in order."""
    doctor = [text[3:] for text in turns if text.startswith('D: ')]
    joined = ' '.join(doctor)
    gaps = [name for name, patterns in SPEAKING.items() if not re.search('|'.join(patterns), joined, re.I)]
    words = sum(len(text[3:].split()) for text in turns)
    if words < MIN_WORDS:
        gaps.append(f'only {words} words')
    if any(first[0] == second[0] for first, second in zip(turns, turns[1:])):
        gaps.append('one speaker twice in a row')
    for text in doctor:
        if text.count('?') > 1 or re.search(r", and (do|does|is|are|has|have|did|can|what|how|when)\b[^.]*\?", text):
            gaps.append('more than one question at once: ' + text[:50])
        if len(text.split()) > MAX_TURN:
            gaps.append('too long without a pause: ' + text[:50])
    return gaps


def letter_words(lines):
    """Words between the greeting (and Re: line) and the closing."""
    start = next(n for n, line in enumerate(lines) if line.startswith('Dear')) + 1
    if start < len(lines) and lines[start].startswith('Re:'):
        start += 1
    end = next((n for n, line in enumerate(lines) if line.startswith('Yours')), len(lines))
    return ' '.join(lines[start:end])


def letter_gaps(lines):
    body = letter_words(lines)
    gaps = []
    if not 180 <= len(body.split()) <= 205:
        gaps.append(f'{len(body.split())} words, not about 180–200')
    if not REQUEST.search(body):
        gaps.append('no clear request')
    if judged := JUDGEMENT.search(body):
        gaps.append(f'judgemental wording: {judged[0]}')
    return gaps
