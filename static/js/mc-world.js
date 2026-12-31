// Engine 3D Minecraft + Mẹ Thiên Nhiên + Intro Cutscene (Three.js)
window.MCWorld = (function () {
    const texLoader = new THREE.TextureLoader();
    const texCache = {};

    function loadTex(url, pixelated = true) {
        if (texCache[url]) return texCache[url];
        const t = texLoader.load(url);
        if (pixelated) {
            t.magFilter = THREE.NearestFilter;
            t.minFilter = THREE.NearestFilter;
            t.generateMipmaps = false;
        }
        t.colorSpace = THREE.SRGBColorSpace || undefined;
        texCache[url] = t;
        return t;
    }

    // Tạo material cho từng mặt BoxGeometry từ skin Minecraft 64x64 (hỗ trợ cả HD 2048x2048!)
    function setFaceUV(geometry, faceIdx, x, y, w, h, texW = 64, texH = 64) {
        // Three.js BoxGeometry UV order: +x (0), -x (1), +y (2), -y (3), +z (4), -z (5)
        const u0 = x / texW;
        const u1 = (x + w) / texW;
        const v0 = 1 - (y + h) / texH;
        const v1 = 1 - y / texH;
        const uv = geometry.attributes.uv;
        const base = faceIdx * 4;
        uv.setXY(base + 0, u0, v1);
        uv.setXY(base + 1, u1, v1);
        uv.setXY(base + 2, u0, v0);
        uv.setXY(base + 3, u1, v0);
        uv.needsUpdate = true;
    }

    function applyMinecraftBoxUV(geom, u, v, w, h, d) {
        // Layout chuẩn Minecraft skin:
        // top: (u+d, v, w, d)
        // bottom: (u+d+w, v, w, d)
        // right (-x / +x): in Three.js looking at +z front:
        //   +x (index 0) is character's LEFT side -> (u+d+w, v+d, d, h)
        //   -x (index 1) is character's RIGHT side -> (u, v+d, d, h)
        //   +y (index 2) top -> (u+d, v, w, d)
        //   -y (index 3) bottom -> (u+d+w, v, w, d)
        //   +z (index 4) front -> (u+d, v+d, w, h)
        //   -z (index 5) back -> (u+2*d+w, v+d, w, h)
        setFaceUV(geom, 0, u + d + w, v + d, d, h);
        setFaceUV(geom, 1, u, v + d, d, h);
        setFaceUV(geom, 2, u + d, v, w, d);
        setFaceUV(geom, 3, u + d + w, v, w, d);
        setFaceUV(geom, 4, u + d, v + d, w, h);
        setFaceUV(geom, 5, u + 2 * d + w, v + d, w, h);
    }

    function createMinecraftCharacter(skinUrl, { slim = false, scale = 1.0, showOuterLayer = true } = {}) {
        const tex = loadTex(skinUrl, true);
        const matInner = new THREE.MeshLambertMaterial({ map: tex, transparent: true, alphaTest: 0.1 });
        const matOuter = new THREE.MeshLambertMaterial({
            map: tex,
            transparent: true,
            alphaTest: 0.05,
            side: THREE.DoubleSide
        });

        const group = new THREE.Group();
        const u = 0.0625 * scale; // 1 pixel = 1/16 block
        const armW = slim ? 3 : 4;

        // Head
        const headPivot = new THREE.Group();
        headPivot.position.set(0, 24 * u, 0);
        const headGeom = new THREE.BoxGeometry(8 * u, 8 * u, 8 * u);
        applyMinecraftBoxUV(headGeom, 0, 0, 8, 8, 8);
        const headMesh = new THREE.Mesh(headGeom, matInner);
        headMesh.position.y = 4 * u;
        headMesh.castShadow = true;
        headPivot.add(headMesh);

        if (showOuterLayer) {
            const hatGeom = new THREE.BoxGeometry(8.9 * u, 8.9 * u, 8.9 * u);
            applyMinecraftBoxUV(hatGeom, 32, 0, 8, 8, 8);
            const hatMesh = new THREE.Mesh(hatGeom, matOuter);
            hatMesh.position.y = 4 * u;
            headPivot.add(hatMesh);
        }
        group.add(headPivot);

        // Body
        const bodyGeom = new THREE.BoxGeometry(8 * u, 12 * u, 4 * u);
        applyMinecraftBoxUV(bodyGeom, 16, 16, 8, 12, 4);
        const bodyMesh = new THREE.Mesh(bodyGeom, matInner);
        bodyMesh.position.y = 18 * u;
        bodyMesh.castShadow = true;
        group.add(bodyMesh);

        if (showOuterLayer) {
            const jacketGeom = new THREE.BoxGeometry(8.5 * u, 12.5 * u, 4.5 * u);
            applyMinecraftBoxUV(jacketGeom, 16, 32, 8, 12, 4);
            const jacketMesh = new THREE.Mesh(jacketGeom, matOuter);
            jacketMesh.position.y = 18 * u;
            group.add(jacketMesh);
        }

        // Right Arm (-x)
        const rightArmPivot = new THREE.Group();
        rightArmPivot.position.set(-(4 + armW / 2) * u, 22 * u, 0);
        const raGeom = new THREE.BoxGeometry(armW * u, 12 * u, 4 * u);
        applyMinecraftBoxUV(raGeom, 40, 16, armW, 12, 4);
        const raMesh = new THREE.Mesh(raGeom, matInner);
        raMesh.position.y = -4 * u;
        raMesh.castShadow = true;
        rightArmPivot.add(raMesh);
        group.add(rightArmPivot);

        // Left Arm (+x)
        const leftArmPivot = new THREE.Group();
        leftArmPivot.position.set((4 + armW / 2) * u, 22 * u, 0);
        const laGeom = new THREE.BoxGeometry(armW * u, 12 * u, 4 * u);
        applyMinecraftBoxUV(laGeom, 32, 48, armW, 12, 4);
        const laMesh = new THREE.Mesh(laGeom, matInner);
        laMesh.position.y = -4 * u;
        laMesh.castShadow = true;
        leftArmPivot.add(laMesh);
        group.add(leftArmPivot);

        // Right Leg (-x)
        const rightLegPivot = new THREE.Group();
        rightLegPivot.position.set(-2 * u, 12 * u, 0);
        const rlGeom = new THREE.BoxGeometry(4 * u, 12 * u, 4 * u);
        applyMinecraftBoxUV(rlGeom, 0, 16, 4, 12, 4);
        const rlMesh = new THREE.Mesh(rlGeom, matInner);
        rlMesh.position.y = -6 * u;
        rlMesh.castShadow = true;
        rightLegPivot.add(rlMesh);
        group.add(rightLegPivot);

        // Left Leg (+x)
        const leftLegPivot = new THREE.Group();
        leftLegPivot.position.set(2 * u, 12 * u, 0);
        const llGeom = new THREE.BoxGeometry(4 * u, 12 * u, 4 * u);
        applyMinecraftBoxUV(llGeom, 16, 48, 4, 12, 4);
        const llMesh = new THREE.Mesh(llGeom, matInner);
        llMesh.position.y = -6 * u;
        llMesh.castShadow = true;
        leftLegPivot.add(llMesh);
        group.add(leftLegPivot);

        group.userData = { headPivot, rightArmPivot, leftArmPivot, rightLegPivot, leftLegPivot };
        return group;
    }

    function createNameTag(text, color = "#ffffff", bg = "rgba(0,0,0,0.62)") {
        const canvas = document.createElement("canvas");
        canvas.width = 512;
        canvas.height = 96;
        const ctx = canvas.getContext("2d");
        ctx.font = "bold 40px MinecraftUnicode, Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const tw = Math.min(480, ctx.measureText(text).width + 44);
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.roundRect((512 - tw) / 2, 16, tw, 64, 12);
        ctx.fill();
        ctx.fillStyle = color;
        ctx.fillText(text, 256, 49);
        const tex = new THREE.CanvasTexture(canvas);
        const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
        const sprite = new THREE.Sprite(mat);
        sprite.scale.set(3.2, 0.6, 1);
        return sprite;
    }

    // Tạo cây sồi Minecraft (block gỗ + tán lá xanh)
    let sharedTrunkMat = null;
    let sharedLeavesMat = null;
    let sharedSaplingMat = null;

    function getTreeMaterials() {
        if (!sharedTrunkMat) {
            const logSide = loadTex("/static/assets/oak_log.png");
            const logTop = loadTex("/static/assets/oak_log_top.png");
            sharedTrunkMat = [
                new THREE.MeshLambertMaterial({ map: logSide }),
                new THREE.MeshLambertMaterial({ map: logSide }),
                new THREE.MeshLambertMaterial({ map: logTop }),
                new THREE.MeshLambertMaterial({ map: logTop }),
                new THREE.MeshLambertMaterial({ map: logSide }),
                new THREE.MeshLambertMaterial({ map: logSide })
            ];
            const leafTex = loadTex("/static/assets/oak_leaves.png");
            sharedLeavesMat = new THREE.MeshLambertMaterial({
                map: leafTex,
                color: 0x57b83c,
                transparent: true,
                alphaTest: 0.3
            });
            const sapTex = loadTex("/static/assets/oak_sapling.png");
            sharedSaplingMat = new THREE.MeshLambertMaterial({
                map: sapTex,
                transparent: true,
                alphaTest: 0.2,
                side: THREE.DoubleSide
            });
        }
        return { sharedTrunkMat, sharedLeavesMat, sharedSaplingMat };
    }

    function createSaplingMesh() {
        const { sharedSaplingMat } = getTreeMaterials();
        const g = new THREE.Group();
        const planeGeom = new THREE.PlaneGeometry(0.85, 0.85);
        const p1 = new THREE.Mesh(planeGeom, sharedSaplingMat);
        p1.position.y = 0.42;
        p1.rotation.y = Math.PI / 4;
        const p2 = new THREE.Mesh(planeGeom, sharedSaplingMat);
        p2.position.y = 0.42;
        p2.rotation.y = -Math.PI / 4;
        g.add(p1, p2);
        return g;
    }

    function createOakTreeMesh(scale = 1.0) {
        const { sharedTrunkMat, sharedLeavesMat } = getTreeMaterials();
        const g = new THREE.Group();
        const trunkGeom = new THREE.BoxGeometry(0.85, 4.0, 0.85);
        const trunk = new THREE.Mesh(trunkGeom, sharedTrunkMat);
        trunk.position.y = 2.0;
        trunk.castShadow = true;
        g.add(trunk);

        const layer1 = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.5, 3.6), sharedLeavesMat);
        layer1.position.y = 4.2;
        layer1.castShadow = true;
        const layer2 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.1, 2.6), sharedLeavesMat);
        layer2.position.y = 5.4;
        layer2.castShadow = true;
        const layer3 = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 1.4), sharedLeavesMat);
        layer3.position.y = 6.2;
        g.add(layer1, layer2, layer3);
        g.scale.setScalar(scale);
        return g;
    }

    // Dựng thế giới mặt đất (rộng, bằng phẳng kiểu bãi rừng trống Minecraft)
    function buildGroundWorld(scene, worldSize = 44) {
        const grassTop = loadTex("/static/assets/grass_block_top.png");
        grassTop.wrapS = grassTop.wrapT = THREE.RepeatWrapping;
        grassTop.repeat.set(worldSize, worldSize);
        const dirtTex = loadTex("/static/assets/dirt.png");
        dirtTex.wrapS = dirtTex.wrapT = THREE.RepeatWrapping;
        dirtTex.repeat.set(worldSize, 2);

        // Mặt đất cỏ xanh nhạt hơi khô (phù hợp ý tưởng rừng đang cần hồi sinh)
        const groundMat = new THREE.MeshLambertMaterial({ map: grassTop, color: 0xa2b66b });
        const ground = new THREE.Mesh(new THREE.PlaneGeometry(worldSize, worldSize), groundMat);
        ground.rotation.x = -Math.PI / 2;
        ground.receiveShadow = true;
        scene.add(ground);

        // Nền đất nâu phía ngoài
        const outerGround = new THREE.Mesh(
            new THREE.PlaneGeometry(180, 180),
            new THREE.MeshLambertMaterial({ map: dirtTex, color: 0x8f7758 })
        );
        outerGround.rotation.x = -Math.PI / 2;
        outerGround.position.y = -0.05;
        scene.add(outerGround);

        // Lưới mờ chia ô trồng cây
        const grid = new THREE.GridHelper(worldSize, worldSize, 0x3b4d2a, 0x627345);
        grid.position.y = 0.015;
        grid.material.opacity = 0.18;
        grid.material.transparent = true;
        scene.add(grid);

        // Hàng rào gỗ quanh khu vực trồng rừng
        const planksTex = loadTex("/static/assets/oak_planks.png");
        const fenceMat = new THREE.MeshLambertMaterial({ map: planksTex });
        const half = worldSize / 2;
        const borders = [
            [0, half, worldSize + 1, 0.9],
            [0, -half, worldSize + 1, 0.9],
            [half, 0, 0.9, worldSize + 1],
            [-half, 0, 0.9, worldSize + 1]
        ];
        borders.forEach(([x, z, w, d]) => {
            const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 0.65, d), fenceMat);
            wall.position.set(x, 0.32, z);
            scene.add(wall);
        });

        // Bệ đá kim cương nhỏ nơi Mẹ Thiên Nhiên đứng
        const diamondTex = loadTex("/static/assets/diamond_block.png");
        const diamondMat = new THREE.MeshLambertMaterial({ map: diamondTex });
        const ped = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.25, 3.2), diamondMat);
        ped.position.set(0, 0.125, 0);
        scene.add(ped);

        return ground;
    }

    // Âm thanh gõ phím & nổ TNT bằng Web Audio API (không cần tải thêm file)
    function createSFX() {
        let ctx = null;
        function ensure() {
            if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
            if (ctx.state === "suspended") ctx.resume().catch(() => {});
            return ctx;
        }
        return {
            keyClick() {
                try {
                    const c = ensure();
                    const o = c.createOscillator();
                    const g = c.createGain();
                    o.type = "triangle";
                    o.frequency.value = 500 + Math.random() * 420;
                    g.gain.setValueAtTime(0.05, c.currentTime);
                    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.035);
                    o.connect(g); g.connect(c.destination);
                    o.start(); o.stop(c.currentTime + 0.04);
                } catch (e) {}
            },
            tntBoom() {
                try {
                    const c = ensure();
                    const bufSize = c.sampleRate * 0.9;
                    const buf = c.createBuffer(1, bufSize, c.sampleRate);
                    const data = buf.getChannelData(0);
                    for (let i = 0; i < bufSize; i++) {
                        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (c.sampleRate * 0.26));
                    }
                    const noise = c.createBufferSource();
                    noise.buffer = buf;
                    const filter = c.createBiquadFilter();
                    filter.type = "lowpass";
                    filter.frequency.setValueAtTime(520, c.currentTime);
                    filter.frequency.exponentialRampToValueAtTime(70, c.currentTime + 0.85);
                    const g = c.createGain();
                    g.gain.setValueAtTime(0.65, c.currentTime);
                    g.gain.exponentialRampToValueAtTime(0.01, c.currentTime + 0.88);
                    noise.connect(filter); filter.connect(g); g.connect(c.destination);
                    noise.start();
                } catch (e) {}
            },
            plantPop() {
                try {
                    const c = ensure();
                    const o = c.createOscillator();
                    const g = c.createGain();
                    o.type = "sine";
                    o.frequency.setValueAtTime(320, c.currentTime);
                    o.frequency.exponentialRampToValueAtTime(640, c.currentTime + 0.11);
                    g.gain.setValueAtTime(0.12, c.currentTime);
                    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.13);
                    o.connect(g); g.connect(c.destination);
                    o.start(); o.stop(c.currentTime + 0.14);
                } catch (e) {}
            },
            growChime() {
                try {
                    const c = ensure();
                    [523, 659, 784].forEach((freq, i) => {
                        const o = c.createOscillator();
                        const g = c.createGain();
                        o.type = "sine";
                        o.frequency.value = freq;
                        const t = c.currentTime + i * 0.06;
                        g.gain.setValueAtTime(0.1, t);
                        g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
                        o.connect(g); g.connect(c.destination);
                        o.start(t); o.stop(t + 0.26);
                    });
                } catch (e) {}
            }
        };
    }

    // =========================================================================
    // ĐOẠN PHIM MỞ ĐẦU (INTRO CUTSCENE) 3D ĐỒNG BỘ GIỌNG AI MẸ THIÊN NHIÊN
    // 1. Nhà chỉ huy Kim Cương + Bàn ghế gỗ + TV Sony chỉ số môi trường + PC Dell + gõ phím cạch cạch
    // 2. Bay trên cao qua bãi rừng trống không có 1 tí cây nào
    // 3. Rừng xanh nguyên vẹn -> TNT nổ tung thành vùng đất trắng tinh
    // 4. Mẹ Thiên Nhiên: "CÁC CON, HÀNH ĐỘNG!"
    // =========================================================================
    function playIntroCutscene({ container, audioUrls = {}, showMuteButton = false, onComplete }) {
        const sfx = createSFX();
        const overlay = document.createElement("div");
        overlay.style.cssText = "position:fixed;inset:0;z-index:1500;background:#000;overflow:hidden;";
        overlay.innerHTML = `
            <div id="intro-canvas-host" style="width:100%;height:100%;"></div>
            <div id="intro-flash" style="position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none;transition:opacity 0.08s linear;"></div>
            <div id="intro-banner" style="position:absolute;top:24px;left:50%;transform:translateX(-50%);background:rgba(0,0,0,0.6);color:#7ef9a9;padding:8px 18px;border-radius:999px;font-size:14px;border:1px solid rgba(126,249,169,0.45);letter-spacing:0.6px;">
                PHIM MỞ ĐẦU • HÀNH ĐỘNG BẢO VỆ MÔI TRƯỜNG
            </div>
            <div id="intro-sub" style="position:absolute;bottom:48px;left:50%;transform:translateX(-50%);max-width:86%;background:rgba(0,0,0,0.72);backdrop-filter:blur(8px);color:#fff;padding:14px 26px;border-radius:10px;font-size:clamp(16px,2.2vw,24px);text-align:center;line-height:1.45;border:1px solid rgba(255,255,255,0.18);"></div>
            <div id="intro-final-cta" style="position:absolute;inset:0;display:none;align-items:flex-end;justify-content:center;padding-bottom:168px;background:radial-gradient(circle, rgba(16,124,16,0.12), rgba(0,0,0,0.32));pointer-events:none;">
                <div style="font-size:clamp(34px,6vw,76px);color:#fff;text-shadow:0 6px 28px rgba(0,0,0,0.95), 0 0 42px #37f57f;font-weight:800;letter-spacing:2px;text-align:center;padding:0 20px;">
                    CÁC CON, HÀNH ĐỘNG!
                </div>
            </div>
            <div style="position:absolute;top:22px;right:22px;display:flex;gap:8px;align-items:center;">
                <button id="intro-mute-btn" type="button" class="wui-btn" style="background:rgba(20,20,20,0.82);color:#7ef9a9;border-color:rgba(126,249,169,0.45);">🔊 Bật tiếng</button>
                <button id="intro-skip-btn" type="button" class="wui-btn" style="background:rgba(20,20,20,0.75);color:#fff;border-color:rgba(255,255,255,0.25);">Bỏ qua</button>
            </div>
        `;
        (container || document.body).appendChild(overlay);

        const host = overlay.querySelector("#intro-canvas-host");
        const flashEl = overlay.querySelector("#intro-flash");
        const subEl = overlay.querySelector("#intro-sub");
        const finalCta = overlay.querySelector("#intro-final-cta");
        const skipBtn = overlay.querySelector("#intro-skip-btn");
        const muteBtn = overlay.querySelector("#intro-mute-btn");
        if (!showMuteButton) muteBtn.style.display = "none";
        let isMuted = showMuteButton ? Boolean(window.__GAME_MUTED__) : false;

        function updateMuteBtnUI() {
            muteBtn.textContent = isMuted ? "🔇 Đã tắt tiếng" : "🔊 Đang bật tiếng";
            muteBtn.style.color = isMuted ? "#fca5a5" : "#7ef9a9";
            muteBtn.style.borderColor = isMuted ? "rgba(252,165,165,0.5)" : "rgba(126,249,169,0.45)";
        }
        updateMuteBtnUI();

        muteBtn.addEventListener("click", () => {
            isMuted = !isMuted;
            window.__GAME_MUTED__ = isMuted;
            updateMuteBtnUI();
            if (isMuted) {
                if (currentAudio) { currentAudio.muted = true; }
            } else {
                // Mở khóa & phát lại clip hiện tại nếu trình duyệt điện thoại vừa chặn autoplay
                if (currentAudio) {
                    currentAudio.muted = false;
                    currentAudio.play().catch(() => {});
                } else if (sceneIdx >= 0 && scenes[sceneIdx]) {
                    playClip(shoutTriggered ? "/static/audio/cta_shout.mp3" : scenes[sceneIdx].audio);
                }
            }
        });

        const renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.setSize(window.innerWidth, window.innerHeight);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        host.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        scene.background = new THREE.Color(0x0b1726);
        scene.fog = new THREE.Fog(0x0b1726, 22, 90);

        const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 220);

        const ambient = new THREE.AmbientLight(0xffffff, 0.72);
        scene.add(ambient);
        const dirLight = new THREE.DirectionalLight(0xffffff, 0.95);
        dirLight.position.set(16, 28, 12);
        scene.add(dirLight);

        // --- SCENE GROUP 1: NHÀ CHỈ HUY KIM CƯƠNG (tại x = 0, z = 0) ---
        const hqGroup = new THREE.Group();
        const diamondMat = new THREE.MeshLambertMaterial({ map: loadTex("/static/assets/diamond_block.png") });
        const glassMat = new THREE.MeshLambertMaterial({ map: loadTex("/static/assets/glass.png"), transparent: true, opacity: 0.45 });
        const plankMat = new THREE.MeshLambertMaterial({ map: loadTex("/static/assets/oak_planks.png") });

        // Sàn, trần, tường kim cương
        const floor = new THREE.Mesh(new THREE.BoxGeometry(12, 0.5, 10), diamondMat);
        floor.position.set(0, -0.25, 0);
        hqGroup.add(floor);
        const ceiling = new THREE.Mesh(new THREE.BoxGeometry(12, 0.5, 10), diamondMat);
        ceiling.position.set(0, 5.25, 0);
        hqGroup.add(ceiling);
        const backWall = new THREE.Mesh(new THREE.BoxGeometry(12, 5.2, 0.5), diamondMat);
        backWall.position.set(0, 2.6, -4.8);
        hqGroup.add(backWall);
        const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.5, 5.2, 10), diamondMat);
        leftWall.position.set(-5.8, 2.6, 0);
        hqGroup.add(leftWall);
        const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.5, 5.2, 10), glassMat);
        rightWall.position.set(5.8, 2.6, 0);
        hqGroup.add(rightWall);

        // Bàn gỗ & ghế gỗ
        const deskTop = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.18, 1.6), plankMat);
        deskTop.position.set(0, 1.15, -1.6);
        hqGroup.add(deskTop);
        [[-1.6, -2.2], [1.6, -2.2], [-1.6, -1.0], [1.6, -1.0]].forEach(([lx, lz]) => {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.15, 0.16), plankMat);
            leg.position.set(lx, 0.575, lz);
            hqGroup.add(leg);
        });
        const chairSeat = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.14, 1.0), plankMat);
        chairSeat.position.set(0, 0.65, -0.35);
        const chairBack = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.1, 0.14), plankMat);
        chairBack.position.set(0, 1.25, 0.1);
        hqGroup.add(chairSeat, chairBack);

        // Bàn phím & chuột
        const kb = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.06, 0.34), new THREE.MeshLambertMaterial({ color: 0x22262e }));
        kb.position.set(-0.1, 1.27, -1.35);
        const mouse = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.24), new THREE.MeshLambertMaterial({ color: 0x2f3542 }));
        mouse.position.set(0.65, 1.27, -1.35);
        hqGroup.add(kb, mouse);

        // Màn hình PC DELL ULTRASHARP đặt phẳng sát mặt bàn gỗ (mặt trên bàn = 1.24)
        const pcStand = new THREE.Mesh(
            new THREE.PlaneGeometry(1.45, 1.35),
            new THREE.MeshBasicMaterial({ map: loadTex("/static/assets/DELL ULTRASHARP.png", false), transparent: true })
        );
        // Ảnh Dell có viền trống dưới chân đế nên hạ xuống 1.66 để chân đế cắm phẳng xuống mặt bàn
        pcStand.position.set(-0.1, 1.66, -1.98);
        hqGroup.add(pcStand);

        // Lớp phủ số liệu nhỏ trực tiếp trên màn hình Dell
        const pcScreenCanvas = document.createElement("canvas");
        pcScreenCanvas.width = 256; pcScreenCanvas.height = 160;
        const pcSCtx = pcScreenCanvas.getContext("2d");
        pcSCtx.fillStyle = "#061524"; pcSCtx.fillRect(0, 0, 256, 160);
        pcSCtx.fillStyle = "#ff4d4f"; pcSCtx.font = "bold 20px MinecraftUnicode, sans-serif";
        pcSCtx.fillText("CANH BAO DO", 18, 42);
        pcSCtx.fillStyle = "#4ade80"; pcSCtx.font = "16px MinecraftUnicode, sans-serif";
        pcSCtx.fillText("CO2: 468 ppm", 18, 82);
        pcSCtx.fillText("RUNG: 14%", 18, 112);
        pcSCtx.fillText("NHIET: +1.8C", 18, 140);
        const pcOverlay = new THREE.Mesh(
            new THREE.PlaneGeometry(1.16, 0.76),
            new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(pcScreenCanvas) })
        );
        pcOverlay.position.set(-0.1, 1.84, -1.96);
        hqGroup.add(pcOverlay);

        // TV to đùng gắn trên tường hậu (khung MODEL TV TACH NEN.png + canvas live chỉ số môi trường)
        const tvCanvas = document.createElement("canvas");
        tvCanvas.width = 640;
        tvCanvas.height = 380;
        const tvCtx = tvCanvas.getContext("2d");
        const tvCanvasTex = new THREE.CanvasTexture(tvCanvas);

        function drawTVMetrics(t) {
            tvCtx.fillStyle = "#08121f";
            tvCtx.fillRect(0, 0, 640, 380);
            tvCtx.fillStyle = "#ff4d4f";
            tvCtx.font = "bold 28px MinecraftUnicode, Segoe UI, sans-serif";
            tvCtx.fillText("⚠ BÁO ĐỘNG MÔI TRƯỜNG TOÀN CẦU", 28, 48);
            tvCtx.fillStyle = "#8ee3ff";
            tvCtx.font = "18px MinecraftUnicode, Segoe UI, sans-serif";
            tvCtx.fillText("HỆ THỐNG GIÁM SÁT TRÁI ĐẤT • LIVE", 28, 78);

            const co2 = Math.min(480, 412 + Math.floor(t * 9));
            const forest = Math.max(12, 68 - Math.floor(t * 8));
            const temp = (1.1 + t * 0.14).toFixed(1);

            const cards = [
                { label: "CO₂ KHÍ QUYỂN", val: `${co2} ppm`, col: "#ff6b6b", x: 28 },
                { label: "ĐỘ CHE PHỦ RỪNG", val: `${forest}%`, col: "#feca57", x: 228 },
                { label: "NHIỆT ĐỘ TĂNG", val: `+${temp}°C`, col: "#ff9f43", x: 428 }
            ];
            cards.forEach((c) => {
                tvCtx.fillStyle = "rgba(255,255,255,0.08)";
                tvCtx.fillRect(c.x, 108, 182, 112);
                tvCtx.fillStyle = "#cbd5e1";
                tvCtx.font = "14px MinecraftUnicode, Segoe UI, sans-serif";
                tvCtx.fillText(c.label, c.x + 14, 140);
                tvCtx.fillStyle = c.col;
                tvCtx.font = "bold 32px MinecraftUnicode, Segoe UI, sans-serif";
                tvCtx.fillText(c.val, c.x + 14, 190);
            });

            // Biểu đồ suy giảm rừng xanh
            tvCtx.strokeStyle = "#334155";
            tvCtx.lineWidth = 2;
            tvCtx.strokeRect(28, 245, 584, 104);
            tvCtx.strokeStyle = "#ff4d4f";
            tvCtx.lineWidth = 4;
            tvCtx.beginPath();
            for (let i = 0; i <= 14; i++) {
                const px = 42 + i * 39;
                const py = 265 + Math.min(72, i * 4.2 + Math.sin(t * 4 + i) * 6);
                if (i === 0) tvCtx.moveTo(px, py); else tvCtx.lineTo(px, py);
            }
            tvCtx.stroke();
            tvCanvasTex.needsUpdate = true;
        }
        drawTVMetrics(0);

        // TV to đùng gắn trên tường hậu: đặt khung ở sau (-4.42) và màn hình số liệu Ở TRƯỚC (-4.34)
        // để không bị vùng trắng đặc của ảnh MODEL TV TACH NEN.png che mất số liệu!
        const tvFrame = new THREE.Mesh(
            new THREE.PlaneGeometry(7.2, 5.05),
            new THREE.MeshBasicMaterial({ map: loadTex("/static/assets/MODEL TV TACH NEN.png", false), transparent: true })
        );
        tvFrame.position.set(0, 2.85, -4.42);
        hqGroup.add(tvFrame);

        const tvScreen = new THREE.Mesh(
            new THREE.PlaneGeometry(5.72, 3.22),
            new THREE.MeshBasicMaterial({ map: tvCanvasTex })
        );
        tvScreen.position.set(0, 2.91, -4.34);
        hqGroup.add(tvScreen);

        // Mẹ Thiên Nhiên ngồi gõ phím
        const motherHQ = createMinecraftCharacter("/static/assets/SKIN MODEL.png", { slim: true, scale: 1.05 });
        motherHQ.position.set(0, 0.2, -0.35);
        motherHQ.rotation.y = Math.PI; // quay mặt về phía PC & TV
        hqGroup.add(motherHQ);
        scene.add(hqGroup);

        // --- SCENE GROUP 2: BÃI RỪNG TRỐNG (tại x = 120) ---
        const barrenGroup = new THREE.Group();
        barrenGroup.position.set(120, 0, 0);
        const barrenGround = new THREE.Mesh(
            new THREE.PlaneGeometry(90, 90),
            new THREE.MeshLambertMaterial({ map: loadTex("/static/assets/dirt.png"), color: 0x9b805e })
        );
        barrenGround.rotation.x = -Math.PI / 2;
        barrenGroup.add(barrenGround);
        scene.add(barrenGroup);

        // --- SCENE GROUP 3: RỪNG XANH + TNT NỔ TUNG (tại x = -120) ---
        const forestGroup = new THREE.Group();
        forestGroup.position.set(-120, 0, 0);
        const forestFloorTex = loadTex("/static/assets/grass_block_top.png");
        forestFloorTex.wrapS = forestFloorTex.wrapT = THREE.RepeatWrapping;
        forestFloorTex.repeat.set(30, 30);
        const forestFloor = new THREE.Mesh(
            new THREE.PlaneGeometry(70, 70),
            new THREE.MeshLambertMaterial({ map: forestFloorTex, color: 0x7cb342 })
        );
        forestFloor.rotation.x = -Math.PI / 2;
        forestGroup.add(forestFloor);

        const forestTrees = [];
        for (let i = 0; i < 48; i++) {
            const tx = (Math.random() - 0.5) * 44;
            const tz = (Math.random() - 0.5) * 44;
            const tree = createOakTreeMesh(0.85 + Math.random() * 0.45);
            tree.position.set(tx, 0, tz);
            forestGroup.add(tree);
            forestTrees.push(tree);
        }

        const tntMat = [
            new THREE.MeshLambertMaterial({ map: loadTex("/static/assets/tnt_side.png") }),
            new THREE.MeshLambertMaterial({ map: loadTex("/static/assets/tnt_side.png") }),
            new THREE.MeshLambertMaterial({ map: loadTex("/static/assets/tnt_top.png") }),
            new THREE.MeshLambertMaterial({ map: loadTex("/static/assets/tnt_bottom.png") }),
            new THREE.MeshLambertMaterial({ map: loadTex("/static/assets/tnt_side.png") }),
            new THREE.MeshLambertMaterial({ map: loadTex("/static/assets/tnt_side.png") })
        ];
        const tntBlocks = [];
        [[-8, -6], [7, -5], [0, 0], [-6, 8], [8, 7]].forEach(([bx, bz]) => {
            const b = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 1.4), tntMat);
            b.position.set(bx, 18 + Math.random() * 6, bz);
            b.visible = false;
            forestGroup.add(b);
            tntBlocks.push(b);
        });

        // Hạt mảnh vỡ nổ
        const debris = [];
        for (let i = 0; i < 45; i++) {
            const dm = new THREE.Mesh(
                new THREE.BoxGeometry(0.6, 0.6, 0.6),
                new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xff9f43 : 0x57606f })
            );
            dm.visible = false;
            forestGroup.add(dm);
            debris.push({
                mesh: dm,
                vx: (Math.random() - 0.5) * 18,
                vy: 6 + Math.random() * 14,
                vz: (Math.random() - 0.5) * 18
            });
        }
        scene.add(forestGroup);

        // --- SCENE GROUP 4: MẸ THIÊN NHIÊN TRƯỚC KHU NHÀ CHỈ HUY KIM CƯƠNG (tại x = 0, z = 120) ---
        const finaleGroup = new THREE.Group();
        finaleGroup.position.set(0, 0, 120);
        const fFloor = new THREE.Mesh(
            new THREE.PlaneGeometry(50, 50),
            new THREE.MeshLambertMaterial({ map: loadTex("/static/assets/grass_block_top.png"), color: 0x5c7a49 })
        );
        fFloor.rotation.x = -Math.PI / 2;
        finaleGroup.add(fFloor);
        // Bệ và tường Kim Cương phía sau để giữ đúng bối cảnh nhà chỉ huy Kim Cương
        const fPed = new THREE.Mesh(new THREE.BoxGeometry(6, 0.35, 6), diamondMat);
        fPed.position.set(0, 0.175, 0);
        finaleGroup.add(fPed);
        const fBack = new THREE.Mesh(new THREE.BoxGeometry(11, 5.4, 0.6), diamondMat);
        fBack.position.set(0, 2.7, -4.2);
        finaleGroup.add(fBack);
        const fLeft = new THREE.Mesh(new THREE.BoxGeometry(0.6, 5.4, 8), diamondMat);
        fLeft.position.set(-5.2, 2.7, -0.5);
        const fRight = new THREE.Mesh(new THREE.BoxGeometry(0.6, 5.4, 8), diamondMat);
        fRight.position.set(5.2, 2.7, -0.5);
        const fRoof = new THREE.Mesh(new THREE.BoxGeometry(11, 0.5, 8.2), diamondMat);
        fRoof.position.set(0, 5.45, -0.4);
        finaleGroup.add(fLeft, fRight, fRoof);
        const fLight = new THREE.PointLight(0x7ef9a9, 1.8, 22);
        fLight.position.set(0, 4.2, 3.2);
        finaleGroup.add(fLight);

        const motherFinal = createMinecraftCharacter("/static/assets/SKIN MODEL.png", { slim: true, scale: 1.25 });
        motherFinal.position.set(0, 0.35, 0);
        finaleGroup.add(motherFinal);
        scene.add(finaleGroup);

        // Âm thanh từng đoạn (sử dụng file AI edge-tts đã tạo)
        const scenes = [
            {
                dur: 5.8,
                audio: "/static/audio/intro_1.mp3",
                sub: "“Từ căn phòng chỉ huy này, ta nhìn thấy từng chỉ số sinh tồn của Trái Đất đang chạm mức báo động đỏ.”"
            },
            {
                dur: 6.2,
                audio: "/static/audio/intro_2.mp3",
                sub: "“Hãy nhìn xem... những cánh rừng từng xanh ngát nay chỉ còn là một bãi đất trống hoang tàn, không còn một bóng cây nào.”"
            },
            {
                dur: 6.8,
                audio: "/static/audio/intro_3.mp3",
                sub: "“Chỉ trong tích tắc, sự tàn phá của con người đã thiêu rụi cả một hệ sinh thái, biến rừng xanh trù phú thành vùng đất chết.”"
            },
            {
                dur: 8.2,
                audio: "/static/audio/intro_4.mp3",
                sub: "“Ta không thể chờ đợi thêm nữa. Hãy mang tri thức và đôi bàn tay của mình để hồi sinh lại mảng xanh.”"
            }
        ];

        let stopped = false;
        let rafId = null;
        let currentAudio = null;
        let sceneIdx = -1;
        let sceneStart = 0;
        let boomTriggered = false;
        let shoutTriggered = false;
        let lastClick = 0;

        function playShout() {
            try {
                // Dừng hẳn audio trước đó để KHÔNG BAO GIỜ bị đè tiếng!
                if (currentAudio) {
                    currentAudio.pause();
                    currentAudio = null;
                }
                subEl.textContent = "“CÁC CON, HÀNH ĐỘNG NGAY!”";
                if (isMuted) return;
                const url = audioUrls["/static/audio/cta_shout.mp3"] || "/static/audio/cta_shout.mp3";
                const a = new Audio(url);
                a.volume = 1.0;
                a.muted = isMuted;
                currentAudio = a;
                a.play().catch(() => {
                    // Nếu điện thoại chặn autoplay, cập nhật trạng thái nút nhắc bấm bật tiếng
                    muteBtn.textContent = "🔊 Bấm để nghe tiếng!";
                });
            } catch (e) {}
        }

        function playClip(url) {
            try {
                if (currentAudio) { currentAudio.pause(); currentAudio = null; }
                const src = audioUrls[url] || url;
                const a = new Audio(src);
                a.volume = 0.96;
                a.muted = isMuted;
                currentAudio = a;
                if (!isMuted) {
                    a.play().catch(() => {
                        muteBtn.textContent = "🔊 Bấm để nghe tiếng!";
                    });
                }
            } catch (e) {}
        }

        function cleanup() {
            if (stopped) return;
            stopped = true;
            if (rafId) cancelAnimationFrame(rafId);
            if (currentAudio) { currentAudio.pause(); currentAudio = null; }
            window.removeEventListener("resize", onResize);
            renderer.dispose();
            overlay.remove();
            if (onComplete) onComplete();
        }

        skipBtn.addEventListener("click", cleanup);

        function onResize() {
            camera.aspect = window.innerWidth / window.innerHeight;
            camera.updateProjectionMatrix();
            renderer.setSize(window.innerWidth, window.innerHeight);
        }
        window.addEventListener("resize", onResize);

        const startAll = performance.now();

        function enterScene(i, now) {
            sceneIdx = i;
            sceneStart = now;
            const sc = scenes[i];
            subEl.textContent = sc.sub;
            playClip(sc.audio);
            if (i === 0) {
                scene.background = new THREE.Color(0x0b1726);
                scene.fog.color.setHex(0x0b1726);
            } else if (i === 1) {
                scene.background = new THREE.Color(0x9fb2c2);
                scene.fog.color.setHex(0x9fb2c2);
            } else if (i === 2) {
                scene.background = new THREE.Color(0x6fb1e8);
                scene.fog.color.setHex(0x6fb1e8);
                boomTriggered = false;
                tntBlocks.forEach((b) => { b.visible = true; });
            } else if (i === 3) {
                scene.background = new THREE.Color(0x102a1d);
                scene.fog.color.setHex(0x102a1d);
                shoutTriggered = false;
            }
        }

        function tick(now) {
            if (stopped) return;
            rafId = requestAnimationFrame(tick);

            // Tính cảnh hiện tại theo thời gian
            let elapsedTotal = (now - startAll) / 1000;
            let acc = 0;
            let wantIdx = 0;
            for (let i = 0; i < scenes.length; i++) {
                acc += scenes[i].dur;
                if (elapsedTotal < acc) { wantIdx = i; break; }
                wantIdx = scenes.length;
            }
            if (wantIdx >= scenes.length) {
                cleanup();
                return;
            }
            if (wantIdx !== sceneIdx) enterScene(wantIdx, now);

            const st = (now - sceneStart) / 1000;

            if (sceneIdx === 0) {
                // Quay trong phòng chỉ huy Kim Cương + gõ phím cạch cạch
                camera.position.set(Math.sin(st * 0.45) * 3.1, 2.35 + Math.sin(st * 0.6) * 0.15, 2.75);
                camera.lookAt(0, 2.05, -2.5);
                drawTVMetrics(st);
                const { rightArmPivot, leftArmPivot } = motherHQ.userData;
                rightArmPivot.rotation.x = -1.25 + Math.sin(st * 22) * 0.14;
                leftArmPivot.rotation.x = -1.25 + Math.cos(st * 20) * 0.14;
                if (now - lastClick > 140) {
                    lastClick = now;
                    sfx.keyClick();
                }
            } else if (sceneIdx === 1) {
                // Bay trên cao qua bãi rừng trống hoang tàn
                camera.position.set(120 + Math.sin(st * 0.35) * 14, 18 - st * 0.8, 22 - st * 4.5);
                camera.lookAt(120, 0, -4);
            } else if (sceneIdx === 2) {
                // Rừng xanh -> TNT rơi -> Nổ tung thành đất trắng tinh
                let shakeX = 0, shakeY = 0;
                if (st < 2.6) {
                    tntBlocks.forEach((b, idx) => {
                        b.position.y = Math.max(0.7, 16 - st * (7 + idx * 0.4));
                        b.scale.setScalar(st > 1.8 ? (1 + Math.sin(st * 30) * 0.12) : 1);
                    });
                } else {
                    if (!boomTriggered) {
                        boomTriggered = true;
                        sfx.tntBoom();
                        flashEl.style.opacity = "0.95";
                        setTimeout(() => { flashEl.style.opacity = "0"; }, 180);
                        tntBlocks.forEach((b) => { b.visible = false; });
                        forestTrees.forEach((tr) => { tr.visible = false; });
                        forestFloor.material.color.setHex(0xdcdde1); // trắng tinh sau vụ nổ
                        scene.background = new THREE.Color(0x9da5ae);
                        scene.fog.color.setHex(0x9da5ae);
                        debris.forEach((d) => {
                            d.mesh.visible = true;
                            d.mesh.position.set((Math.random() - 0.5) * 8, 1.5, (Math.random() - 0.5) * 8);
                        });
                    }
                    const dt = st - 2.6;
                    if (dt < 1.2) {
                        shakeX = (Math.random() - 0.5) * (1.2 - dt) * 1.4;
                        shakeY = (Math.random() - 0.5) * (1.2 - dt) * 1.4;
                    }
                    debris.forEach((d) => {
                        d.mesh.position.x += d.vx * 0.016;
                        d.mesh.position.y = Math.max(0.2, d.mesh.position.y + d.vy * 0.016 - 9.8 * dt * 0.02);
                        d.mesh.position.z += d.vz * 0.016;
                    });
                }
                camera.position.set(-120 + Math.sin(st * 0.5) * 16 + shakeX, 16 + shakeY, 26 - st * 1.2);
                camera.lookAt(-120, 2, 0);
            } else if (sceneIdx === 3) {
                camera.position.set(Math.sin(st * 0.4) * 1.15, 2.32, 125.6 - Math.min(2.0, st * 0.35));
                camera.lookAt(0, 1.85, 120);
                motherFinal.userData.rightArmPivot.rotation.x = -0.7 - Math.sin(st * 4) * 0.15;
                motherFinal.userData.leftArmPivot.rotation.x = -0.7 + Math.sin(st * 4) * 0.15;
                // Chờ intro_4.mp3 dứt hẳn (~5.5s) rồi mới dừng audio cũ & phát duy nhất câu chốt thật rõ ràng, không đè tiếng!
                if (st > 5.5 && !shoutTriggered) {
                    shoutTriggered = true;
                    finalCta.style.display = "flex";
                    playShout();
                }
            }

            renderer.render(scene, camera);
        }

        rafId = requestAnimationFrame(tick);
        return { stop: cleanup };
    }

    return {
        loadTex,
        createMinecraftCharacter,
        createNameTag,
        createSaplingMesh,
        createOakTreeMesh,
        buildGroundWorld,
        createSFX,
        playIntroCutscene
    };
})();
