// WinUI 3 Custom UI Components (Không dùng alert / confirm / prompt / select mặc định)
window.WUI = (function () {
    let toastBox = null;

    function ensureToastBox() {
        if (!toastBox) {
            toastBox = document.createElement("div");
            toastBox.className = "wui-toast-container";
            document.body.appendChild(toastBox);
        }
        return toastBox;
    }

    function toast(message, type = "info", duration = 3000) {
        const box = ensureToastBox();
        const el = document.createElement("div");
        el.className = `wui-toast ${type}`;
        el.textContent = message;
        box.appendChild(el);
        setTimeout(() => {
            el.style.opacity = "0";
            el.style.transition = "opacity 0.25s ease";
            setTimeout(() => el.remove(), 260);
        }, duration);
    }

    function confirmDialog({ title = "Xác nhận", message = "", confirmText = "Xác nhận", cancelText = "Hủy", danger = false }) {
        return new Promise((resolve) => {
            const backdrop = document.createElement("div");
            backdrop.className = "wui-dialog-backdrop open";
            backdrop.innerHTML = `
                <div class="wui-dialog" role="dialog" aria-modal="true">
                    <div class="wui-dialog-body">
                        <h3 class="wui-dialog-title"></h3>
                        <p class="wui-dialog-content"></p>
                    </div>
                    <div class="wui-dialog-footer">
                        <button type="button" class="wui-btn" data-act="cancel"></button>
                        <button type="button" class="wui-btn ${danger ? "wui-btn-danger" : "wui-btn-primary"}" data-act="ok"></button>
                    </div>
                </div>
            `;
            backdrop.querySelector(".wui-dialog-title").textContent = title;
            backdrop.querySelector(".wui-dialog-content").textContent = message;
            backdrop.querySelector("[data-act='cancel']").textContent = cancelText;
            backdrop.querySelector("[data-act='ok']").textContent = confirmText;

            function close(result) {
                backdrop.remove();
                resolve(result);
            }
            backdrop.querySelector("[data-act='cancel']").addEventListener("click", () => close(false));
            backdrop.querySelector("[data-act='ok']").addEventListener("click", () => close(true));
            backdrop.addEventListener("click", (e) => {
                if (e.target === backdrop) close(false);
            });
            document.body.appendChild(backdrop);
        });
    }

    function alertDialog({ title = "Thông báo", message = "", buttonText = "Đã hiểu" }) {
        return new Promise((resolve) => {
            const backdrop = document.createElement("div");
            backdrop.className = "wui-dialog-backdrop open";
            backdrop.innerHTML = `
                <div class="wui-dialog" role="dialog" aria-modal="true">
                    <div class="wui-dialog-body">
                        <h3 class="wui-dialog-title"></h3>
                        <p class="wui-dialog-content"></p>
                    </div>
                    <div class="wui-dialog-footer">
                        <button type="button" class="wui-btn wui-btn-primary" data-act="ok"></button>
                    </div>
                </div>
            `;
            backdrop.querySelector(".wui-dialog-title").textContent = title;
            backdrop.querySelector(".wui-dialog-content").textContent = message;
            backdrop.querySelector("[data-act='ok']").textContent = buttonText;
            backdrop.querySelector("[data-act='ok']").addEventListener("click", () => {
                backdrop.remove();
                resolve();
            });
            document.body.appendChild(backdrop);
        });
    }

    function initDropdown(el, { options = [], value = null, onChange = null }) {
        el.classList.add("wui-dropdown");
        el.innerHTML = `
            <button type="button" class="wui-dropdown-trigger"><span class="wui-dropdown-label"></span></button>
            <div class="wui-dropdown-menu"></div>
        `;
        const trigger = el.querySelector(".wui-dropdown-trigger");
        const label = el.querySelector(".wui-dropdown-label");
        const menu = el.querySelector(".wui-dropdown-menu");
        let currentVal = value !== null ? value : (options[0] ? options[0].value : null);

        function render() {
            menu.innerHTML = "";
            options.forEach((opt) => {
                const div = document.createElement("div");
                div.className = "wui-dropdown-option" + (String(opt.value) === String(currentVal) ? " selected" : "");
                div.textContent = opt.label;
                div.addEventListener("click", (e) => {
                    e.stopPropagation();
                    currentVal = opt.value;
                    label.textContent = opt.label;
                    el.classList.remove("open");
                    render();
                    if (onChange) onChange(currentVal, opt);
                });
                menu.appendChild(div);
            });
            const found = options.find((o) => String(o.value) === String(currentVal)) || options[0];
            label.textContent = found ? found.label : "Chọn...";
        }

        trigger.addEventListener("click", (e) => {
            e.stopPropagation();
            document.querySelectorAll(".wui-dropdown.open").forEach((d) => {
                if (d !== el) d.classList.remove("open");
            });
            el.classList.toggle("open");
        });

        render();
        return {
            getValue: () => currentVal,
            setValue: (v) => { currentVal = v; render(); }
        };
    }

    document.addEventListener("click", () => {
        document.querySelectorAll(".wui-dropdown.open").forEach((d) => d.classList.remove("open"));
    });

    // Bộ tải trước toàn bộ tài nguyên (ảnh, font, âm thanh) trước khi chơi
    async function preloadAllAssets(onProgress) {
        const res = await fetch("/api/assets_manifest");
        const manifest = await res.json();
        const tasks = [];
        manifest.images.forEach((url) => tasks.push({ type: "img", url }));
        manifest.audio.forEach((url) => tasks.push({ type: "audio", url }));
        let done = 0;
        const total = tasks.length || 1;
        const audioBuffers = {};

        const report = (url) => {
            done++;
            if (onProgress) onProgress(Math.round((done / total) * 100), done, total, url);
        };

        await Promise.all(tasks.map((t) => new Promise((resolve) => {
            if (t.type === "img") {
                const img = new Image();
                img.onload = () => { report(t.url); resolve(); };
                img.onerror = () => { report(t.url); resolve(); };
                img.src = t.url;
            } else {
                fetch(t.url)
                    .then((r) => r.blob())
                    .then((blob) => {
                        audioBuffers[t.url] = URL.createObjectURL(blob);
                        report(t.url);
                        resolve();
                    })
                    .catch(() => { report(t.url); resolve(); });
            }
        })));

        // Đợi font Minecraft sẵn sàng
        if (document.fonts && document.fonts.ready) {
            try { await document.fonts.ready; } catch (e) {}
        }
        return { manifest, audioUrls: audioBuffers };
    }

    function formatTime(sec) {
        const s = Math.max(0, Math.floor(sec));
        const m = Math.floor(s / 60);
        const r = s % 60;
        return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
    }

    return { toast, confirmDialog, alertDialog, initDropdown, preloadAllAssets, formatTime };
})();
