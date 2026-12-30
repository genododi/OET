"""Decide which GitHub release holds each original, without moving published ones."""
import collections

TAG='genododi-library-2026-10-19'

def batch_number(row):
    suffix=row['assetPath'].split('/download/',1)[1].split('/',1)[0].removeprefix(TAG)
    return int(suffix[1:]) if suffix else 1

def plan(rows,previous,keep_published=False,limit=500):
    """Return ([(number, rows)], kept published rows by checksum).

    rows: the library's publishable originals by checksum. keep_published is for a
    library that holds only new files: everything published before then stays listed.
    """
    kept={row['sha256']:row for row in previous if keep_published or row['sha256'] in rows}
    counts=collections.Counter(batch_number(row) for row in kept.values());assigned={}
    for sha,row in kept.items():
        if sha in rows:assigned.setdefault(batch_number(row),[]).append(rows[sha])
    number=max(counts,default=1)
    for row in sorted((row for sha,row in rows.items() if sha not in kept),key=lambda row:(row['bytes'],row['id'])):
        if counts[number]>=limit:number+=1
        assigned.setdefault(number,[]).append(row);counts[number]+=1
    return [(number,assigned[number]) for number in sorted(assigned)],kept
