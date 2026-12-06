import base64
import hashlib
import json
from pathlib import Path
import shutil

metadata = Path(__file__).parent
layout = json.loads((metadata / 'archive-layout.json').read_text())
output = Path('output')
output.mkdir()
checksums = metadata / 'SHA256SUMS.txt'
expected = dict((name, digest) for digest, name in
                (line.split() for line in checksums.read_text().splitlines()))
archive = hashlib.sha256()
part_hash = hashlib.sha256()
part_size = 1800 * 1024 * 1024
part = None
index = 0
remaining = 0
total = 0


def close_part():
    part.close()
    assert expected[Path(part.name).name] == part_hash.hexdigest(), part.name


def write(data):
    global part, index, remaining, part_hash, total
    archive.update(data)
    total += len(data)
    pending = memoryview(data)
    while pending:
        if not remaining:
            if part is not None:
                close_part()
            index += 1
            part = (output / f'VoxCPM2-model.tar.part{index:02}').open('wb')
            part_hash = hashlib.sha256()
            remaining = part_size
        segment = pending[:remaining]
        part.write(segment)
        part_hash.update(segment)
        remaining -= len(segment)
        pending = pending[len(segment):]


for name, size, header in layout['entries']:
    write(base64.b64decode(header))
    source = Path('source-model') / name
    assert source.stat().st_size == size, name
    with source.open('rb') as stream:
        while chunk := stream.read(8 * 1024 * 1024):
            write(chunk)
    write(bytes((-size) % 512))

write(bytes(layout['size'] - total))
close_part()
assert archive.hexdigest() == expected['VoxCPM2-model.tar']
assert index == 3
shutil.copy(checksums, output)
shutil.copy(metadata / 'LICENSE', output)
