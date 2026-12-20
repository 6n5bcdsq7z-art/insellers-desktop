"""From desktop/: python3 stage_home.py && cargo tauri dev --config local-home.json"""
from pathlib import Path
import sys, shutil
root=Path(__file__).resolve().parent
app=root.parents[1]/'insellers-vpn-app'
sys.path.insert(0,str(app/'tools'))
from stage_android_ui import stage
out=root/'target/local-home'
stage(app/'miniapp/static',out)
ui=out/'ui'
html=(ui/'index.html').read_text()
assert 'window.__INS_BUNDLED_UI=true;' in html
(ui/'home.html').write_text(html.replace('<head>',"""<head><meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ipc: http://ipc.localhost https://ipc.localhost; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'"><script src="/js/home-api.js"></script>""",1))
shutil.copyfile(root/'home-api.js', ui/'js/home-api.js')
(ui/'js/webupdate.js').write_text('// UI updates ship with the signed app.')
shutil.copyfile(root/'dist/index.html', ui/'index.html')
# Include the verified snapshot in standard CI builds from the desktop repo alone.
if '--publish-snapshot' in sys.argv:
    for asset in ui.rglob('*'):
        if asset.is_file() and asset != ui/'index.html':
            dst=root/'dist'/asset.relative_to(ui)
            dst.parent.mkdir(parents=True,exist_ok=True)
            shutil.copyfile(asset,dst)
