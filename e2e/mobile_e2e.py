import os
import signal
import subprocess
import time
import urllib.request
from playwright.sync_api import sync_playwright

PORT = 4175
BASE_URL = f"http://127.0.0.1:{PORT}"


def wait_for_server(url: str, proc: subprocess.Popen, timeout_sec: float = 15.0) -> None:
    deadline = time.time() + timeout_sec
    while time.time() < deadline:
        if proc.poll() is not None:
            stdout_txt = proc.stdout.read().decode("utf-8", errors="replace") if proc.stdout else ""
            stderr_txt = proc.stderr.read().decode("utf-8", errors="replace") if proc.stderr else ""
            raise RuntimeError(
                f"Preview server exited early with code {proc.returncode}.\n"
                f"STDOUT:\n{stdout_txt}\nSTDERR:\n{stderr_txt}"
            )
        try:
            with urllib.request.urlopen(url, timeout=1) as resp:
                if resp.status == 200:
                    return
        except Exception:
            time.sleep(0.25)
    raise RuntimeError(f"Preview server did not start on {url}")


def attach_error_listeners(page, console_errors: list[str], page_errors: list[str]) -> None:
    def on_console(msg):
        if msg.type != "error":
            return
        txt = msg.text
        # Ignore expected network errors when offline or sandboxed from Firebase/Fonts
        if (
            "Firebase" in txt
            or "firestore" in txt.lower()
            or "ERR_NAME_NOT_RESOLVED" in txt
            or "ERR_INTERNET_DISCONNECTED" in txt
            or "Failed to load resource" in txt
        ):
            return
        console_errors.append(txt)

    page.on("console", on_console)
    page.on("pageerror", lambda err: page_errors.append(str(err)))


def run_suite() -> None:
    proc = subprocess.Popen(
        ["npx", "vite", "preview", "--port", str(PORT), "--host", "127.0.0.1", "--strictPort", "--bypass-lock"],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        start_new_session=True,
    )

    try:
        wait_for_server(BASE_URL, proc)
        console_errors: list[str] = []
        page_errors: list[str] = []

        with sync_playwright() as p:
            browser = p.chromium.launch()

            # =========================================================
            # 1. PORTRAIT MOBILE FLOWS (390x844)
            # =========================================================
            portrait_ctx = browser.new_context(
                viewport={"width": 390, "height": 844},
                device_scale_factor=2,
                has_touch=True,
                is_mobile=True,
                locale="tr-TR",
            )
            page = portrait_ctx.new_page()
            attach_error_listeners(page, console_errors, page_errors)

            page.goto(BASE_URL, wait_until="domcontentloaded", timeout=20000)
            page.wait_for_selector('[data-testid="live-stage-view"]', timeout=15000)
            page.wait_for_timeout(300)

            body_bg = page.evaluate("getComputedStyle(document.body).backgroundColor")
            assert body_bg == "rgb(18, 18, 18)", f"Expected #121212 body bg, got {body_bg}"
            assert page.evaluate("document.documentElement.scrollWidth") <= 390, "Portrait stage overflow"

            # Check initial song & transpose (+1 semitone: Dm -> D#m)
            initial_title = page.locator('[data-testid="current-song-title"]').inner_text()
            assert "Cambaz" in initial_title, f"Unexpected initial song: {initial_title}"
            assert "Dm" in page.locator('[data-testid="current-song-key"]').inner_text()

            page.locator('[data-testid="mobile-stage-settings-btn"]').click()
            page.locator('button[aria-label="Yarım ton yükselt"]').click()
            assert "D#m" in page.locator('[data-testid="current-song-key"]').inner_text()
            assert page.locator('[data-testid="save-transposed-key-btn"]').is_visible()
            saved_transposes = page.evaluate("window.localStorage.getItem('grooveon_song_transposes_v1')")
            assert saved_transposes and "1" in saved_transposes

            # Check moving BPM flow highlight toggle & active line indicator
            flow_btn = page.locator('[data-testid="flow-highlight-toggle"]')
            assert flow_btn.get_attribute("aria-pressed") == "true"
            assert page.locator('[data-testid="active-flow-line"]').is_visible()

            # Test Metronome Sound Toggle & 4-Beat Count-In Overlay
            sound_btn = page.locator('[data-testid="metronome-sound-toggle"]')
            assert sound_btn.get_attribute("aria-pressed") == "false"
            sound_btn.click()
            assert sound_btn.get_attribute("aria-pressed") == "true"

            page.locator('[data-testid="count-in-btn"]').click()
            page.wait_for_selector('[data-testid="count-in-overlay"]', timeout=3000)
            page.get_by_text("Sayımı İptal Et").click()
            assert page.locator('[data-testid="count-in-overlay"]').count() == 0

            # Collapse mobile settings drawer
            page.locator('[data-testid="mobile-stage-settings-btn"]').click()

            # Test Play/Pause auto-scroll & sub-0.4x speed adjustment (down to 0.1x)
            toggle_btn = page.locator('[data-testid="toggle-scroll-btn"]')
            toggle_btn.click()
            assert "Duraklat" in toggle_btn.inner_text()
            toggle_btn.click()
            assert "Akışı Başlat" in toggle_btn.inner_text()

            page.locator('button[aria-label="Akış hızını artır"]').click()
            assert page.locator('[data-testid="scroll-speed-value"]').inner_text() == "1.2x"

            speed_down_btn = page.locator('button[aria-label="Akış hızını azalt"]')
            for _ in range(5):
                speed_down_btn.click()
            assert page.locator('[data-testid="scroll-speed-value"]').inner_text() == "0.35x"
            for _ in range(5):
                speed_down_btn.click()
            assert page.locator('[data-testid="scroll-speed-value"]').inner_text() == "0.1x"

            # Test Adjustable Solo Pause Countdown, Clockwise Snake Border & 3-2-1 Flash
            pause_marker = page.locator('[data-testid="stage-pause-marker"]').first
            pause_marker.scroll_into_view_if_needed()
            reduce_pause_btn = pause_marker.locator('button[aria-label="Duruş süresini 2 saniye azalt"]')
            for _ in range(5):  # 12s -> 2s so 3-2-1 flash appears right away
                reduce_pause_btn.click()
            pause_marker.locator('[data-testid="trigger-pause-btn"]').click()
            page.wait_for_selector('[data-testid="pause-snake-border"]', timeout=3000)
            page.wait_for_selector('[data-testid="pause-countdown-hud"]', timeout=3000)
            page.wait_for_selector('[data-testid="pause-flash-countdown"]', timeout=3000)
            page.locator('[data-testid="pause-extend-btn"]').click()
            page.locator('[data-testid="pause-skip-btn"]').click()
            assert page.locator('[data-testid="pause-snake-border"]').count() == 0

            # Test Bluetooth Pedal / Keyboard Shortcuts (ArrowRight -> next song, ArrowLeft -> prev song)
            page.keyboard.press("ArrowRight")
            page.wait_for_timeout(150)
            assert "Yine" in page.locator('[data-testid="current-song-title"]').inner_text()
            page.keyboard.press("ArrowLeft")
            page.wait_for_timeout(150)
            assert "Cambaz" in page.locator('[data-testid="current-song-title"]').inner_text()

            # Test PageDown pedal scroll on teleprompter
            page.keyboard.press("PageDown")
            page.wait_for_timeout(350)
            assert page.locator('[data-testid="teleprompter-canvas"]').evaluate("el => el.scrollTop") > 0

            # Test Stage Lock & Unlock
            bottom_nav = page.locator('nav[aria-label="Mobil alt gezinme"]')
            page.locator('[data-testid="stage-lock-btn"]').click()
            page.wait_for_selector('[data-testid="stage-unlock-btn"]', timeout=3000)
            assert not bottom_nav.is_visible()
            page.locator('[data-testid="stage-unlock-btn"]').click()
            assert bottom_nav.is_visible()

            # Test Live Stage Cue from mobile queue drawer
            page.locator('button[aria-label="Konser sırasını ve lider kontrollerini aç"]').click()
            page.get_by_role("button", name="NAKARAT TEKRAR").click()
            page.locator('button[aria-label="Paneli kapat"]').click()
            assert "NAKARAT TEKRAR" in page.locator('[data-testid="active-stage-cue"]').inner_text()
            page.locator('button[aria-label="Sahne işaretini kapat"]').click()
            assert page.locator('[data-testid="active-stage-cue"]').count() == 0

            # Test Lazy Repertoire Tab + Share Modal + Formatted Song Add Modal
            bottom_nav.get_by_text("Repertuar").click()
            page.wait_for_selector('[data-testid="repertoire-view"]', timeout=10000)
            assert page.evaluate("document.documentElement.scrollWidth") <= 390, "Portrait repertoire overflow"

            page.locator('[data-testid="share-repertoire-btn"]').click()
            page.wait_for_selector('[data-testid="share-modal"]', timeout=10000)
            assert page.locator('[data-testid="share-download-json-btn"]').is_visible()
            page.locator('[data-testid="share-copy-text-btn"]').click()
            page.locator('[data-testid="close-share-modal-btn"]').click()
            assert page.locator('[data-testid="share-modal"]').count() == 0

            initial_rows = page.locator('[data-testid="repertoire-song-row"]').count()
            page.locator('[data-testid="add-song-btn"]').click()
            page.wait_for_selector('[data-testid="fill-example-song-btn"]', timeout=10000)
            page.locator('[data-testid="fill-example-song-btn"]').click()
            page.locator('[data-testid="editor-bold-btn"]').click()
            page.locator('[data-testid="editor-color-yellow"]').click()
            page.locator('[data-testid="editor-transpose-up"]').click()
            page.locator('[data-testid="editor-pause-toggle"]').click()
            page.locator('[data-testid="editor-insert-pause-btn"]').click()
            page.locator('#song-title-input').fill("Gece E2E Test Parçası")
            page.get_by_role("button", name="Repertuara Ekle").click()
            page.wait_for_timeout(200)
            assert page.locator('[data-testid="repertoire-song-row"]').count() == initial_rows + 1

            # Test chords-over-lyrics pairing + post-add editing of BPM, 0.35x speed & duration sync
            page.locator('[data-testid="add-song-btn"]').click()
            page.wait_for_selector('#song-title-input', timeout=10000)
            page.locator('#song-title-input').fill("Üst Akor E2E Test")
            page.locator('#song-artist-input').fill("Test Grup")
            page.locator('#song-content-textarea').fill(
                "[Nakarat]\nAm          F\nGece boyunca devam eden ritim"
            )
            assert page.locator('[data-testid="editor-merge-chords-btn"]').is_visible()
            page.get_by_role("button", name="Repertuara Ekle").click()
            page.wait_for_timeout(200)
            assert page.locator('[data-testid="repertoire-song-row"]').count() == initial_rows + 2

            # Edit newly added song: adjust BPM, set 4:00 total duration, enable duration sync, set 0.35x speed
            page.locator('button[aria-label="Üst Akor E2E Test parçasını düzenle"]').click()
            page.wait_for_selector('[data-testid="editor-scroll-mode-duration"]', timeout=10000)
            prev_bpm = int(page.locator('#song-bpm-input').input_value())
            page.locator('[data-testid="editor-bpm-up"]').click()
            assert int(page.locator('#song-bpm-input').input_value()) == prev_bpm + 1
            page.locator('#song-duration-input').fill("4:00")
            page.locator('[data-testid="editor-scroll-mode-duration"]').click()
            for _ in range(4):  # 1.0x -> 0.8x -> 0.6x -> 0.4x -> 0.35x
                page.locator('[data-testid="editor-speed-down"]').click()
            assert page.locator('[data-testid="editor-speed-value"]').inner_text() == "0.35x"
            page.get_by_role("button", name="Değişiklikleri Kaydet").click()
            page.wait_for_timeout(200)

            # Re-open editor to confirm speed & duration mode persisted cleanly
            page.locator('button[aria-label="Üst Akor E2E Test parçasını düzenle"]').click()
            page.wait_for_selector('[data-testid="editor-speed-value"]', timeout=10000)
            assert page.locator('#song-duration-input').input_value() == "4:00"
            assert page.locator('[data-testid="editor-speed-value"]').inner_text() == "0.35x"
            assert page.locator('[data-testid="editor-scroll-mode-duration"]').get_attribute("aria-pressed") == "true"
            page.locator('button[aria-label="Düzenleyiciyi kapat"]').click()
            page.wait_for_timeout(150)

            # Open newly edited song on stage & verify chord-lyric single line + duration sync + speed
            page.locator('button[aria-label="Üst Akor E2E Test parçasını sahnede şimdi çal"]').click()
            page.wait_for_selector('[data-testid="live-stage-view"]', timeout=10000)
            assert "Üst Akor E2E Test" in page.locator('[data-testid="current-song-title"]').inner_text()
            assert page.locator('[data-testid="duration-sync-badge"]').is_visible()
            assert page.locator('[data-testid="duration-sync-toggle"]').get_attribute("aria-pressed") == "true"
            assert page.locator('[data-testid="scroll-speed-value"]').inner_text() == "0.35x"

            lyric_rows = page.locator('[data-testid="teleprompter-canvas"] [data-stage-line="lyric"]')
            assert lyric_rows.count() == 1, f"Expected 1 unified chord+lyric row, got {lyric_rows.count()}"
            paired_row = lyric_rows.first
            paired_chords = paired_row.locator('[data-testid="chord-symbol"]').all_inner_texts()
            assert paired_chords == ["Am", "F"], f"Expected ['Am', 'F'] paired on same row, got {paired_chords}"
            paired_text = paired_row.inner_text()
            assert "Gece boyunca" in paired_text and "devam eden ritim" in paired_text, f"Missing lyric text in row: {paired_text}"

            page.locator('[data-testid="stage-edit-song-btn"]').click()
            page.wait_for_selector('#song-title-input', timeout=10000)
            page.locator('button[aria-label="Düzenleyiciyi kapat"]').click()
            page.wait_for_timeout(150)

            # Return to Setlists test via bottom nav
            bottom_nav.get_by_text("Setlistler").click()
            page.wait_for_selector('[data-testid="setlist-view"]', timeout=10000)
            assert page.evaluate("document.documentElement.scrollWidth") <= 390, "Portrait setlist overflow"

            before_items = page.locator('[data-testid="setlist-item-row"]').count()
            page.locator('[data-testid="add-break-btn"]').click()
            assert page.locator('[data-testid="setlist-item-row"]').count() == before_items + 1

            page.locator('[data-testid="print-setlist-btn"]').click()
            page.wait_for_selector('[data-testid="setlist-print-modal"]', timeout=10000)
            assert page.locator('[data-testid="trigger-print-pdf-btn"]').is_visible()
            page.locator('[data-testid="copy-setlist-text-btn"]').click()
            page.locator('[data-testid="close-print-modal-btn"]').click()
            assert page.locator('[data-testid="setlist-print-modal"]').count() == 0

            # Test Offline Mode Resilience
            portrait_ctx.set_offline(True)
            page.evaluate("window.dispatchEvent(new Event('offline'))")
            page.wait_for_timeout(150)
            assert page.get_by_text("Çevrimdışı mod", exact=False).is_visible()
            bottom_nav.get_by_text("Canlı Sahne").click()
            page.wait_for_selector('[data-testid="live-stage-view"]', timeout=5000)
            portrait_ctx.set_offline(False)
            portrait_ctx.close()

            # =========================================================
            # 2. LANDSCAPE MUSIC-STAND FLOW (844x390)
            # =========================================================
            landscape_ctx = browser.new_context(
                viewport={"width": 844, "height": 390},
                device_scale_factor=2,
                has_touch=True,
                is_mobile=True,
                locale="tr-TR",
            )
            lpage = landscape_ctx.new_page()
            attach_error_listeners(lpage, console_errors, page_errors)
            lpage.goto(BASE_URL, wait_until="domcontentloaded", timeout=20000)
            lpage.wait_for_selector('[data-testid="live-stage-view"]', timeout=15000)
            lpage.wait_for_timeout(200)

            assert lpage.evaluate("document.documentElement.scrollWidth") <= 844, "Landscape overflow"
            canvas_height = lpage.locator('[data-testid="teleprompter-canvas"]').evaluate("el => el.clientHeight")
            assert canvas_height >= 160, f"Landscape teleprompter too cramped: {canvas_height}px"
            note_visible = lpage.locator(".landscape-hide-note").is_visible()
            assert not note_visible, "Stage note should hide in short landscape viewport"
            landscape_ctx.close()

            # =========================================================
            # 3. WHATSAPP DEEP LINK JOIN FLOW (/?join=SHN-7K4M)
            # =========================================================
            join_ctx = browser.new_context(
                viewport={"width": 390, "height": 844},
                device_scale_factor=2,
                has_touch=True,
                is_mobile=True,
                locale="tr-TR",
            )
            jpage = join_ctx.new_page()
            attach_error_listeners(jpage, console_errors, page_errors)
            jpage.goto(f"{BASE_URL}/?join=SHN-7K4M", wait_until="domcontentloaded", timeout=20000)
            jpage.wait_for_selector('[data-testid="band-invite-view"]', timeout=15000)

            assert jpage.locator("#join-code-input").input_value() == "SHN-7K4M"
            jpage.locator("#join-name-input").fill("Deniz Sahne")
            jpage.get_by_role("button", name="Gruba Katıl").click()
            jpage.wait_for_timeout(200)
            assert "Deniz Sahne" in jpage.locator('[data-testid="band-invite-view"]').inner_text()
            join_ctx.close()

            # =========================================================
            # 4. EXTERNAL CLOUD INVITE CODE RETENTION (/?join=SHN-9Z8X)
            # =========================================================
            ext_ctx = browser.new_context(
                viewport={"width": 390, "height": 844},
                device_scale_factor=2,
                has_touch=True,
                is_mobile=True,
                locale="tr-TR",
            )
            epage = ext_ctx.new_page()
            attach_error_listeners(epage, console_errors, page_errors)
            epage.goto(f"{BASE_URL}/?join=SHN-9Z8X", wait_until="domcontentloaded", timeout=20000)
            epage.wait_for_selector('[data-testid="band-invite-view"]', timeout=15000)

            assert epage.locator("#join-code-input").input_value() == "SHN-9Z8X"
            stored_code = epage.evaluate("window.sessionStorage.getItem('grooveon_pending_join_code')")
            assert stored_code == "SHN-9Z8X", f"Expected persisted invite code, got {stored_code}"
            assert epage.locator('[data-testid="join-card-google-signin-btn"]').is_visible()
            ext_ctx.close()

            # =========================================================
            # 5. SHARED SONG LINK IMPORT FLOW (/?importSong=...)
            # =========================================================
            import base64
            import json

            shared_payload = json.dumps(
                {
                    "v": 1,
                    "kind": "song",
                    "song": {
                        "t": "Paylaşılan E2E Şarkısı",
                        "a": "GrooveOn Test",
                        "k": "Am",
                        "b": 115,
                        "d": 195,
                        "p": 0,
                        "c": "Türkçe Rock",
                        "n": "Solo sonrası büyük giriş",
                        "x": "[Nakarat]\n[Am]**Merhaba** {sarı:sahne!}\n{pause:8 | Solo}",
                    },
                },
                ensure_ascii=False,
            ).encode("utf-8")
            encoded_song = base64.urlsafe_b64encode(shared_payload).decode("ascii").rstrip("=")

            share_ctx = browser.new_context(
                viewport={"width": 390, "height": 844},
                device_scale_factor=2,
                has_touch=True,
                is_mobile=True,
                locale="tr-TR",
            )
            spage = share_ctx.new_page()
            attach_error_listeners(spage, console_errors, page_errors)
            spage.goto(f"{BASE_URL}/?importSong={encoded_song}", wait_until="domcontentloaded", timeout=20000)
            spage.wait_for_selector('[data-testid="shared-import-banner"]', timeout=15000)
            assert "Paylaşılan E2E Şarkısı" in spage.locator('[data-testid="shared-import-banner"]').inner_text()
            spage.locator('[data-testid="confirm-shared-import-btn"]').click()
            spage.wait_for_selector('[data-testid="repertoire-view"]', timeout=10000)
            assert "Paylaşılan E2E Şarkısı" in spage.locator('[data-testid="repertoire-view"]').inner_text()
            share_ctx.close()

            # =========================================================
            # 6. ENGLISH (en-US) PORTRAIT MOBILE FLOWS (390x844)
            # =========================================================
            en_ctx = browser.new_context(
                viewport={"width": 390, "height": 844},
                device_scale_factor=2,
                has_touch=True,
                is_mobile=True,
                locale="en-US",
            )
            en_page = en_ctx.new_page()
            attach_error_listeners(en_page, console_errors, page_errors)

            en_page.goto(BASE_URL, wait_until="domcontentloaded", timeout=20000)
            en_page.wait_for_selector('[data-testid="live-stage-view"]', timeout=15000)
            en_page.wait_for_timeout(300)

            # 6.1 Auto-detection in en-US context
            assert en_page.evaluate("document.documentElement.lang") == "en", (
                f"Expected <html lang='en'>, got {en_page.evaluate('document.documentElement.lang')}"
            )
            assert en_page.title() == "GrooveOn — Live Stage & Repertoire", (
                f"Unexpected EN document.title: {en_page.title()}"
            )

            en_bottom_nav = en_page.locator('nav[aria-label="Mobile bottom navigation"]')
            assert en_bottom_nav.is_visible()
            nav_text = en_bottom_nav.inner_text()
            for expected_tab in ("Live Stage", "Setlists", "Repertoire", "Band & Invite"):
                assert expected_tab in nav_text, f"Missing EN nav tab '{expected_tab}' in '{nav_text}'"
            assert en_page.evaluate("document.documentElement.scrollWidth") <= 390, "EN portrait stage overflow"

            # Verify zero horizontal overflow across all 4 tabs in EN
            en_bottom_nav.get_by_text("Setlists").click()
            en_page.wait_for_selector('[data-testid="setlist-view"]', timeout=10000)
            assert en_page.evaluate("document.documentElement.scrollWidth") <= 390, "EN portrait setlists overflow"

            en_bottom_nav.get_by_text("Repertoire").click()
            en_page.wait_for_selector('[data-testid="repertoire-view"]', timeout=10000)
            assert en_page.evaluate("document.documentElement.scrollWidth") <= 390, "EN portrait repertoire overflow"

            en_bottom_nav.get_by_text("Band & Invite").click()
            en_page.wait_for_selector('[data-testid="band-invite-view"]', timeout=10000)
            assert en_page.evaluate("document.documentElement.scrollWidth") <= 390, "EN portrait band overflow"

            # 6.2 Language switching (EN -> TR -> EN) via header & band switchers + 44px touch target + reload persistence
            band_switcher = en_page.locator('[data-testid="band-language-switcher"]')
            assert band_switcher.is_visible()
            band_switcher_box = band_switcher.bounding_box()
            assert band_switcher_box and band_switcher_box["height"] >= 44, (
                f"Band language switcher height must be >= 44px, got {band_switcher_box}"
            )
            band_tr_btn = band_switcher.get_by_role("button", name="Türkçe")
            band_tr_box = band_tr_btn.bounding_box()
            assert band_tr_box and band_tr_box["height"] >= 44, (
                f"Band switcher button height must be >= 44px, got {band_tr_box}"
            )

            # Switch EN -> TR via header switcher
            header_switcher = en_page.locator('[data-testid="language-switcher"]')
            header_switcher.locator('[data-testid="lang-btn-tr"]').click()
            en_page.wait_for_timeout(150)
            assert en_page.evaluate("document.documentElement.lang") == "tr"
            assert en_page.evaluate("window.localStorage.getItem('grooveon_locale_v1')") == "tr"
            assert "Canlı Sahne" in en_page.locator('nav[aria-label="Mobil alt gezinme"]').inner_text()

            # Switch TR -> EN via band switcher
            band_switcher.get_by_role("button", name="English").click()
            en_page.wait_for_timeout(150)
            assert en_page.evaluate("document.documentElement.lang") == "en"
            assert en_page.evaluate("window.localStorage.getItem('grooveon_locale_v1')") == "en"

            # Reload persistence check
            en_page.reload(wait_until="domcontentloaded", timeout=20000)
            en_page.wait_for_selector('[data-testid="live-stage-view"]', timeout=15000)
            assert en_page.evaluate("document.documentElement.lang") == "en"

            # ?lang=tr query override + URL cleanup on manual switch back to EN
            en_page.goto(f"{BASE_URL}/?lang=tr", wait_until="domcontentloaded", timeout=20000)
            en_page.wait_for_selector('[data-testid="live-stage-view"]', timeout=15000)
            assert en_page.evaluate("document.documentElement.lang") == "tr"
            en_page.locator('[data-testid="language-switcher"] [data-testid="lang-btn-en"]').click()
            en_page.wait_for_timeout(150)
            assert en_page.evaluate("document.documentElement.lang") == "en"
            assert "lang=" not in en_page.url, f"Expected ?lang= to be cleaned from URL, got {en_page.url}"

            # 6.3 Add a song in English & verify it renders in Live Stage in English
            en_bottom_nav = en_page.locator('nav[aria-label="Mobile bottom navigation"]')
            en_bottom_nav.get_by_text("Repertoire").click()
            en_page.wait_for_selector('[data-testid="repertoire-view"]', timeout=10000)
            en_page.get_by_role("button", name="Add New Song").click()
            en_page.wait_for_selector('#song-title-input', timeout=10000)
            en_page.locator('#song-title-input').fill("Midnight Groove EN Test")
            en_page.locator('#song-artist-input').fill("The Test Band")
            en_page.locator('#song-content-textarea').fill(
                "[Chorus]\n[Am]Play it {yellow:highlight} [G]tonight\n{pause:8 | Guitar Solo}"
            )
            en_page.get_by_role("button", name="Add to Repertoire").click()
            en_page.wait_for_timeout(200)
            assert "Midnight Groove EN Test" in en_page.locator('[data-testid="repertoire-view"]').inner_text()

            # 6.5 Open Share / Export modal in English & verify zero overflow
            en_page.locator('[data-testid="share-repertoire-btn"]').click()
            en_page.wait_for_selector('[data-testid="share-modal"]', timeout=10000)
            share_modal_text = en_page.locator('[data-testid="share-modal"]').inner_text()
            assert "Share / Export" in share_modal_text
            assert "Share on WhatsApp" in share_modal_text
            assert en_page.evaluate("document.documentElement.scrollWidth") <= 390, "EN ShareModal overflow"
            en_page.locator('[data-testid="close-share-modal-btn"]').click()
            assert en_page.locator('[data-testid="share-modal"]').count() == 0

            # Play newly added EN song on Live Stage
            en_page.locator('button[aria-label="Play Midnight Groove EN Test live on stage"]').click()
            en_page.wait_for_selector('[data-testid="live-stage-view"]', timeout=10000)
            stage_text = en_page.locator('[data-testid="live-stage-view"]').inner_text()
            assert "Midnight Groove EN Test" in en_page.locator('[data-testid="current-song-title"]').inner_text()
            assert "Guitar Solo" in stage_text
            assert "highlight" in stage_text
            assert "Start" in en_page.locator('[data-testid="toggle-scroll-btn"]').inner_text()

            # 6.4 Open Setlists -> Stage Sheet / PDF print preview in English
            en_bottom_nav.get_by_text("Setlists").click()
            en_page.wait_for_selector('[data-testid="setlist-view"]', timeout=10000)
            en_page.get_by_role("button", name="Stage Sheet / PDF").click()
            en_page.wait_for_selector('[data-testid="setlist-print-modal"]', timeout=10000)
            print_text = en_page.locator('[data-testid="setlist-print-modal"]').inner_text()
            assert "Stage Sheet" in print_text
            assert "Sahne Kağıdı" not in print_text, f"Found stray Turkish in EN print modal: {print_text}"
            assert "şarkı" not in print_text, f"Found stray Turkish 'şarkı' in EN print modal: {print_text}"
            assert en_page.evaluate("document.documentElement.scrollWidth") <= 390, "EN SetlistPrintModal overflow"
            en_page.locator('[data-testid="close-print-modal-btn"]').click()
            assert en_page.locator('[data-testid="setlist-print-modal"]').count() == 0

            # 6.7a Offline banner in English
            en_ctx.set_offline(True)
            en_page.evaluate("window.dispatchEvent(new Event('offline'))")
            en_page.wait_for_timeout(150)
            assert en_page.get_by_text("Offline mode", exact=False).is_visible()
            en_ctx.set_offline(False)
            en_ctx.close()

            # =========================================================
            # 7. ENGLISH LANDSCAPE FLOW (844x390)
            # =========================================================
            en_land_ctx = browser.new_context(
                viewport={"width": 844, "height": 390},
                device_scale_factor=2,
                has_touch=True,
                is_mobile=True,
                locale="en-US",
            )
            en_lpage = en_land_ctx.new_page()
            attach_error_listeners(en_lpage, console_errors, page_errors)
            en_lpage.goto(BASE_URL, wait_until="domcontentloaded", timeout=20000)
            en_lpage.wait_for_selector('[data-testid="live-stage-view"]', timeout=15000)
            en_lpage.wait_for_timeout(200)

            assert en_lpage.evaluate("document.documentElement.lang") == "en"
            assert en_lpage.evaluate("document.documentElement.scrollWidth") <= 844, "EN landscape overflow"
            header_scroll_w = en_lpage.locator("header").evaluate("el => el.scrollWidth")
            assert header_scroll_w <= 844, f"EN landscape header overflow: {header_scroll_w}px"
            header_btn_overflow = en_lpage.evaluate(
                """() => {
                    const buttons = Array.from(document.querySelectorAll('header button'));
                    return buttons
                        .map(b => ({ text: (b.textContent || '').trim(), right: b.getBoundingClientRect().right }))
                        .filter(b => b.right > 844.5);
                }"""
            )
            assert not header_btn_overflow, f"EN landscape header buttons overflow 844px: {header_btn_overflow}"
            en_land_ctx.close()

            # =========================================================
            # 8. ENGLISH WHATSAPP JOIN FLOW (/?join=SHN-7K4M)
            # =========================================================
            en_join_ctx = browser.new_context(
                viewport={"width": 390, "height": 844},
                device_scale_factor=2,
                has_touch=True,
                is_mobile=True,
                locale="en-US",
            )
            en_jpage = en_join_ctx.new_page()
            attach_error_listeners(en_jpage, console_errors, page_errors)
            en_jpage.goto(f"{BASE_URL}/?join=SHN-7K4M", wait_until="domcontentloaded", timeout=20000)
            en_jpage.wait_for_selector('[data-testid="band-invite-view"]', timeout=15000)
            assert en_jpage.evaluate("document.documentElement.lang") == "en"
            assert en_jpage.locator("#join-code-input").input_value() == "SHN-7K4M"
            en_jpage.locator("#join-name-input").fill("Alex Stage")
            en_jpage.get_by_role("button", name="Join Band").click()
            en_jpage.wait_for_timeout(200)
            assert "Alex Stage" in en_jpage.locator('[data-testid="band-invite-view"]').inner_text()
            en_join_ctx.close()

            assert not page_errors, f"Uncaught page errors: {page_errors}"
            assert not console_errors, f"Console errors: {console_errors}"

            print(
                "ALL E2E MOBILE SCENARIOS PASSED! "
                "(TR + EN Portrait 390x844, Auto-Detect & Switcher Persistence, ?lang Override, "
                "Transpose & Persistence, Web Audio Count-In, 0.1x Slow Speed, BPM Flow Highlight, "
                "Solo Snake Countdown & 3-2-1 Flash, Bluetooth Pedal Shortcuts, Stage Lock, Cues, "
                "Editor Bold/Color/Transpose/Pause, Song/Repertoire Share & ?importSong, "
                "PDF Stage Sheet TR+EN, Offline Mode TR+EN, Landscape 844x390 TR+EN, "
                "WhatsApp ?join=SHN-7K4M TR+EN & ?join=SHN-9Z8X)"
            )
            browser.close()
    finally:
        try:
            os.killpg(os.getpgid(proc.pid), signal.SIGTERM)
        except Exception:
            pass
        try:
            proc.wait(timeout=5)
        except Exception:
            try:
                os.killpg(os.getpgid(proc.pid), signal.SIGKILL)
            except Exception:
                pass


if __name__ == "__main__":
    run_suite()
