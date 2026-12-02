from pathlib import Path
import json
import re

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT.parent / '词条品质与Boss金页配置表.md'
OUTPUT = ROOT / 'affix-quality-config.js'

entries = []
bosses = {}
section = None
in_boss_table = False
quality_map = {'多品质': 'multi', '固定蓝': 'blue', '固定紫': 'purple', '固定金': 'gold'}

for raw in SOURCE.read_text(encoding='utf-8').splitlines():
    line = raw.strip()
    if line.startswith('## 二、'):
        section = 'support'
    elif line.startswith('## 三、'):
        section = 'passive'
    elif line.startswith('## 四、'):
        section = 'operation'
    elif line.startswith('## 五、'):
        section = None
    elif line.startswith('## 六、'):
        section = 'boss'
    elif line.startswith('### 2. 分配表'):
        in_boss_table = True
        continue
    elif section == 'boss' and line.startswith('### '):
        in_boss_table = False

    if not line.startswith('|'):
        continue
    cells = [cell.strip() for cell in line.strip('|').split('|')]
    if section in {'support', 'passive', 'operation'} and len(cells) >= 5:
        if cells[0] == '词条' or cells[0].startswith('---'):
            continue
        rule = quality_map.get(cells[2])
        if not rule:
            raise ValueError(f'未知品质规则：{line}')
        entries.append({
            'name': cells[0],
            'kind': section,
            'rule': rule,
            'core': cells[3] == '是',
        })
    elif section == 'boss' and in_boss_table and len(cells) >= 4:
        match = re.match(r'(\d+)／', cells[0])
        if not match:
            continue
        stage = int(match.group(1))
        bosses[str(stage)] = {
            'main': [name for name in cells[2].split('、') if name and name != '—'],
            'related': [name for name in cells[3].split('、') if name and name != '—'],
        }

counts = {kind: sum(entry['kind'] == kind for entry in entries) for kind in ('support', 'passive', 'operation')}
assert counts == {'support': 71, 'passive': 89, 'operation': 63}, counts
assert len(entries) == 223
assert sum(entry['core'] for entry in entries) == 44
assert len(bosses) == 20
assert sum(len(pool['main']) for pool in bosses.values()) == 44

payload = json.dumps({'entries': entries, 'bosses': bosses}, ensure_ascii=False, separators=(',', ':'))
OUTPUT.write_text(
    '/* 词条品质与 Boss 核心池：由配置表 v3 生成，运行时无需读取外部文件。 */\n'
    f'const AFFIX_QUALITY_DATA = Object.freeze({payload});\n',
    encoding='utf-8',
)
print(f'已生成 {OUTPUT.name}：{len(entries)} 条词条，44 条核心，20 个 Boss。')
