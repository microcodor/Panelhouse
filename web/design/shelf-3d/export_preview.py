"""Bundle a double-clickable review copy without duplicating the comics library."""
from pathlib import Path
import re
from prepare_library import INDEX, PREVIEW, embed_index, load, write_changed

root = Path('dist')
html = (root/'index.html').read_text()
def replace_script(match):
    code = (root/match[1]).read_text().replace('</script',r'<\/script')
    return '<script type="module">'+code+'</script>'
def replace_style(match):
    return '<style>'+(root/match[1]).read_text()+'</style>'

html = re.sub(r'<script type="module"[^>]* src="\./([^"]+)"[^>]*></script>',replace_script,html)
html = re.sub(r'<link rel="stylesheet"[^>]* href="\./([^"]+)"[^>]*>',replace_style,html)
write_changed(PREVIEW, embed_index(html, load(INDEX)))
