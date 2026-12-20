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
# Route login and watchdog returns back to the packaged page.
(ui/'index.html').write_text('''<!doctype html><body style="background:black"><script>location.replace('/home.html?app=desktop')</script>''')
