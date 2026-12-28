"""Run against npm start with Python Playwright and Chromium installed."""
import json
import os
from pathlib import Path
from urllib.parse import unquote, urlsplit
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]
BASE=os.environ.get("PASSPORT_URL","http://127.0.0.1:4173").rstrip("/")+"/"
PROOF="https://horizon-testnet.stellar.org"
source=ROOT/"site/demo/original/night-market-042.patch"
out=ROOT/"docs/screenshots"
out.mkdir(exist_ok=True)
manifest=json.loads((ROOT/"site/passport.json").read_text())

proxy_config=None
proxy_env=os.environ.get("PASSPORT_BROWSER_PROXY")
if proxy_env:
    x=urlsplit(proxy_env)
    proxy_config={"server":f"{x.scheme}://{x.hostname}:{x.port}","bypass":"127.0.0.1,localhost"}
    if x.username is not None: proxy_config.update(username=unquote(x.username), password=unquote(x.password or ""))

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get("CHROMIUM_BIN","/usr/bin/chromium"),
                              headless=True,args=["--no-sandbox"],proxy=proxy_config)
    context=browser.new_context(viewport={"width":1440,"height":1100},accept_downloads=True)
    page=context.new_page()
    traffic=[]
    errors=[]
    page.on("request", lambda req: traffic.append((req.method,req.url,req.post_data)))
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("requestfailed", lambda req: print("Request failed:",req.url,req.failure,flush=True))
    page.on("console",lambda msg: print("Browser:",msg.text,flush=True) if msg.type=="error" else None)
    page.goto(BASE)
    expect(page.locator("#verdict")).to_have_attribute("data-state","ready",timeout=26000)
    ledger_urls = []
    expect(page.locator(".stamp[data-state=verified]")).to_have_count(2)
    for role in ("studio","tester"):
        expected=PROOF+"/transactions/"+manifest["roles"][role]["tx"]
        stamp=page.locator("#"+role+"-stamp [data-proof-link]")
        expect(stamp).to_have_attribute("href",expected)
        assert expected in [url for _,url,_ in traffic]
        context_api = context.request.get(expected,timeout=26000)
        assert context_api.ok and context_api.json()["successful"] is True
        ledger_urls.append(expected)
        with page.expect_popup(timeout=26000) as opened:
            stamp.click()
        popup=opened.value
        popup.wait_for_load_state("domcontentloaded",timeout=26000)
        assert popup.url==expected
        popup.close()
    page.locator("#original").click()
    expect(page.locator("#verdict")).to_have_attribute("data-state","match",timeout=10000)
    expect(page.locator("#local-digest")).to_have_text(manifest["digest"])
    page.evaluate("window.scrollTo(0,0)")
    page.screenshot(path=str(out/"01-two-stamps.jpg"),quality=89)
    page.locator("#reexport").click()
    expect(page.locator("#verdict")).to_have_attribute("data-state","different",timeout=10000)
    page.evaluate("window.scrollTo(0,0)")
    page.screenshot(path=str(out/"02-same-name-different-bytes.jpg"),quality=89)
    before=len(traffic)
    page.locator("#patch-file").set_input_files({"name":"any-local-name.patch","mimeType":"text/plain","buffer":source.read_bytes()})
    expect(page.locator("#verdict")).to_have_attribute("data-state","match",timeout=10000)
    assert len(traffic)==before, traffic[before:]
    with page.expect_download() as download:
        page.get_by_text("Download B",exact=True).click()
    assert download.value.suggested_filename==source.name
    assert Path(download.value.path()).read_bytes()==(ROOT/"site/demo/reexport"/source.name).read_bytes()
    ext=[(verb,url,body) for verb,url,body in traffic if not url.startswith(BASE)]
    assert len(ext)==4 and all(verb=="GET" and url.startswith(PROOF+"/transactions/") and body is None for verb,url,body in ext),ext
    assert not errors,errors
    print("LIVE: both Testnet proofs, both samples, same bytes with a new local filename, download, GET-only/no file network traffic, no page errors.")
    print("Verified GET links:", *ledger_urls, sep="\n")
    context.close()

    bad=browser.new_context(viewport={"width":390,"height":844},is_mobile=True,device_scale_factor=1,has_touch=True)
    outage=bad.new_page()
    bad.route(PROOF+"/**", lambda route: route.fulfill(status=503,content_type="application/json",body='{}'))
    outage.goto(BASE)
    expect(outage.locator("#verdict")).to_have_attribute("data-state","unavailable",timeout=15000)
    outage.locator("#reexport").click()
    expect(outage.locator("#local-digest")).to_have_text(__import__("hashlib").sha256((ROOT/"site/demo/reexport"/source.name).read_bytes()).hexdigest())
    expect(outage.locator("#verdict")).to_have_attribute("data-state","unavailable")
    assert outage.evaluate("document.documentElement.scrollWidth === innerWidth")
    bad.unroute(PROOF+"/**")
    outage.locator("#retry").click()
    expect(outage.locator("#verdict")).to_have_attribute("data-state","different",timeout=26000)
    outage.screenshot(path=str(out/"03-mobile.jpg"),quality=87,full_page=True)
    print("MOBILE 390px: no horizontal overflow; mocked 503 does not imply mismatch; live recheck restores true result.")
    bad.close()

    bad=browser.new_context()
    page=bad.new_page()
    def wrong(route):
        if "/operations?" in route.request.url and manifest["roles"]["studio"]["tx"] in route.request.url:
            response=route.fetch(timeout=20000)
            parsed=response.json(); parsed["_embedded"]["records"][0]["source_account"]=manifest["roles"]["tester"]["account"]
            route.fulfill(response=response,json=parsed)
        else:
            route.continue_()
    bad.route(PROOF+"/**",wrong)
    page.goto(BASE)
    expect(page.locator("#verdict")).to_have_attribute("data-state","invalid",timeout=26000)
    page.locator("#original").click()
    expect(page.locator("#verdict")).to_have_attribute("data-state","invalid")
    print("MOCK wrong signer: valid original bytes do not override rejected proof.")
    bad.close()
    browser.close()
