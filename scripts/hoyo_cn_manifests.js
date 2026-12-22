// hoyo_cn_manifests.js — TwintailLauncher 国服（CN）清单生成脚本
// 基于官方 scripts/hoyo_manifests.js（国际服）改写，API 端点已实测验证。
//
// 国服 HoYoPlay API（launcher_id=jGHBHlcOq1，channel=1 sub_channel=1）:
//   combo:  https://hyp-api.mihoyo.com/hyp/hyp-connect/api/getGameComboInfo
//           一次返回 launch_configs + game_branches（与国际服 combo 同构）
//   basic:  getAllGameBasicInfo（背景图）
//   games:  getGames（图标）
//   sophon: https://api-takumi.mihoyo.com/downloader/sophon_chunk/api/getBuild      (GET)
//           https://api-takumi.mihoyo.com/downloader/sophon_chunk/api/getPatchBuild (POST)
//   chunk CDN: autopatchcn.yuanshen.com 等，encryption=0，协议与国际服一致
//
// 用法:
//   node hoyo_cn_manifests.js          # 全新生成（仅当前版本）
//   node hoyo_cn_manifests.js append   # 追加模式：保留旧清单历史版本
// 输出到仓库根目录: hk4e_cn.json hkrpg_cn.json nap_cn.json bh3_cn.json

const {writeFileSync, readFileSync, existsSync} = require('fs');

// ---- 国服 API 端点（已验证） ----
let API = "https://hyp-api.mihoyo.com/hyp/hyp-connect/api/getGameComboInfo?launcher_id=jGHBHlcOq1&sub_channel=1&channel=1&language=zh-cn";
let BASICINFO_API = "https://hyp-api.mihoyo.com/hyp/hyp-connect/api/getAllGameBasicInfo?launcher_id=jGHBHlcOq1&language=zh-cn&game_id=";
let GAMESINFO_API = "https://hyp-api.mihoyo.com/hyp/hyp-connect/api/getGames?launcher_id=jGHBHlcOq1&language=zh-cn";
let SOPHON = "https://api-takumi.mihoyo.com/downloader/sophon_chunk/api";

// ---- 国服遥测域名（TTL 当前版本不消费此字段，纯预留数据） ----
let cnihosts = ["log-upload.mihoyo.com", "prcn-log-upload.mihoyo.com", "uspider.yuanshen.com",
    "cn-public-data-api.mihoyo.com", "minor-api.mihoyo.com", "sdklog.mihoyo.com"];
let cnhsrhosts = ["log-upload.mihoyo.com", "prcn-log-upload.mihoyo.com", "cn-public-data-api.mihoyo.com", "minor-api.mihoyo.com"];
let cnzzzhosts = ["apm-log-upload.mihoyo.com", "zzz-log-upload.mihoyo.com", "log-upload.mihoyo.com", "cn-public-data-api.mihoyo.com", "minor-api.mihoyo.com"];
let cnbhhosts = ["log-upload.mihoyo.com", "cn-public-data-api.mihoyo.com", "minor-api.mihoyo.com"];

// ---- per-game 参数（与国际服清单保持一致，国服构建同引擎） ----
// 注意 xxmi: nap_cn 必须为 false —— TTL 代码里 xxmi 强制 -use-d3d11 的特判只认
// biz=="nap_global"，nap_cn 开 xxmi 会在缺 DX11 参数时注入 DX12 导致崩溃。
const GAMES = {
    hk4e_cn: {
        display_name: "原神 (国服)",
        fps: ["72", "90", "120", "144", "165", "180", "240", "360"],
        switches: {fps_unlocker: true, jadeite: false, xxmi: true, graphics_api: false},
        gfx: {default: "", options: [{value: "", name: ""}]},
        compat: ["noxalia"],
        minrun: ["10.26-proton-ge", "10.0-20251222-proton-cachyos", "10.0-33-proton-em"],
        tricks: [],
        hosts: cnihosts,
        preload_name: "YuanShen",
    },
    hkrpg_cn: {
        display_name: "崩坏：星穹铁道 (国服)",
        fps: ["72", "90", "120"],
        switches: {fps_unlocker: true, jadeite: false, xxmi: true, graphics_api: false},
        gfx: {default: "", options: [{value: "", name: ""}]},
        compat: ["noxalia"],
        minrun: [],
        tricks: ["vcrun2022"],
        hosts: cnhsrhosts,
        preload_name: "StarRail",
    },
    nap_cn: {
        display_name: "绝区零 (国服)",
        fps: ["120"],
        switches: {fps_unlocker: false, jadeite: false, xxmi: false, graphics_api: true},
        gfx: {default: "-use-d3d11", options: [{value: "-use-d3d11", name: "DirectX 11"}, {value: "-use-d3d12", name: "DirectX 12"}]},
        compat: ["noxalia", "gamedrive"],
        minrun: [],
        tricks: [],
        hosts: cnzzzhosts,
        preload_name: "ZenlessZoneZero",
    },
    bh3_cn: {
        display_name: "崩坏3 (国服)",
        fps: ["72", "90", "120", "144", "165", "180", "240", "360"],
        switches: {fps_unlocker: true, jadeite: false, xxmi: true, graphics_api: false},
        gfx: {default: "", options: [{value: "", name: ""}]},
        compat: ["noxalia"],
        minrun: [],
        tricks: [],
        hosts: cnbhhosts,
        preload_name: "BH3",
    },
};
// 国服崩3单区，无 region 拆分；region_code 统一空串
const EXTRA_VOICE_RE = /^[a-z]{2}-[a-z]{2}-\d+$/; // 额外语音包 matching_field（如 en-us-2）

function splitVoice(e) { return EXTRA_VOICE_RE.test(e.matching_field); }

async function queryHoyoPlayApis() {
    let rsp = await fetch(`${API}`);
    let r = await rsp.json();
    let rsp1 = await fetch(`${BASICINFO_API}`);
    let r1 = await rsp1.json();
    let rsp2 = await fetch(`${GAMESINFO_API}`);
    let r2 = await rsp2.json();
    if (r.retcode !== 0 || r1.retcode !== 0 || r2.retcode !== 0) return null;

    let lc = r.data.launch_configs.map((i) => ({
        game_biz: i.game.biz,
        exe_filename: i.exe_file_name,
        installation_dir: i.installation_dir,
        screenshot_dir: i.game_screenshot_dir,
        download_mode: i.default_download_mode,
        audio_pkg_res_dir: i.audio_pkg_res_dir,
    }));

    let bi = r1.data.game_info_list;
    let gii = r2.data.games;
    let bgs = bi.map((i) => ({
        game_biz: i.game.biz,
        background: (i.backgrounds.length === 0) ? "" : i.backgrounds[0].background.url,
        background_video: (i.backgrounds.length === 0) ? "" : (i.backgrounds[0].type === "BACKGROUND_TYPE_VIDEO") ? i.backgrounds[0].video.url : "",
        icon: (gii.filter(e => e.biz === i.game.biz)[0] || {}).display?.icon?.url || "",
    }));

    let br = r.data.game_branches.map((i) => ({
        game_biz: i.game.biz,
        game_id: i.game.id,
        main: i.main,
        preload: i.pre_download,
        enable_base_pkg_preload: i.enable_base_pkg_predownload,
        required_client_version: i.required_client_version,
        region: "", // 国服单区
    }));

    return {launch_configs: lc, branches: br, assets: bgs};
}

async function fetchBuild(pkgs) {
    let rsp = await fetch(`${SOPHON}/getBuild?branch=${pkgs.branch}&package_id=${pkgs.package_id}&password=${pkgs.password}&plat_app=${pkgs.plat_app}&tag=${pkgs.tag}`);
    return await rsp.json();
}

async function fetchPatchBuild(pkgs) {
    let rsp = await fetch(`${SOPHON}/getPatchBuild?branch=${pkgs.branch}&package_id=${pkgs.package_id}&password=${pkgs.password}&plat_app=${pkgs.plat_app}&tag=${pkgs.tag}`, {method: 'POST'});
    return await rsp.json();
}

async function formatPackages(pkgs, biz) {
    let data = [];
    for (const packages of pkgs) {
        let r = await fetchBuild({...packages.main, plat_app: packages.game_id});
        let r1 = await fetchPatchBuild({...packages.main, plat_app: packages.game_id});

        let fg = [], fa = [], dg = [], da = [];

        if (r.retcode === 0 && r1.retcode === 0) {
            let d = r.data, d1 = r1.data;
            let pick = (field) => d.manifests.filter(e => e.matching_field === field)[0];
            let game = pick("game"), en = pick("en-us"), cn = pick("zh-cn"), kr = pick("ko-kr"), jp = pick("ja-jp");

            // 国服无 bh3 多区拆分：biz!=="bh3_global" 分支天然适用，region_code 统一 ""
            const pushFull = (e, dst, extra) => dst.push({
                file_url: `${e.manifest_download.url_prefix}/${e.manifest.id}`,
                compressed_size: `${e.stats.compressed_size}`,
                decompressed_size: `${e.stats.uncompressed_size}`,
                file_hash: e.manifest.checksum,
                file_path: `${e.chunk_download.url_prefix}`,
                region_code: `${packages.region}`,
                ...extra,
            });

            pushFull(game, fg);
            if (biz === "nap_cn") {
                // 绝区零含 mini 语言资源等额外主包分类，全部并入 game full
                let exclude = ["game", "en-us", "zh-cn", "ko-kr", "ja-jp", "mini-en-us", "mini-zh-cn", "mini-ko-kr", "mini-ja-jp"];
                d.manifests.filter(e => !exclude.includes(e.matching_field) && !splitVoice(e))
                    .forEach(e => pushFull(e, fg));
            }

            if (biz !== "bh3_cn") {
                [en, cn, kr, jp].forEach(e => pushFull(e, fa, {language: e.matching_field}));
            }
            d.manifests.filter(e => splitVoice(e)).forEach(e => pushFull(e, fa, {language: e.matching_field.slice(0, 5)}));

            let dpick = (field) => d1.manifests.filter(e => e.matching_field === field)[0];
            let gameDiff = dpick("game"), enDiff = dpick("en-us"), cnDiff = dpick("zh-cn"),
                krDiff = dpick("ko-kr"), jpDiff = dpick("ja-jp");

            const pushDiff = (e, v, extra) => {
                if (!e || !e.stats.hasOwnProperty(`${v}`)) return;
                da.push({
                    file_url: `${e.manifest_download.url_prefix}/${e.manifest.id}`,
                    compressed_size: `${e.stats[v].compressed_size}`,
                    decompressed_size: `${e.stats[v].uncompressed_size}`,
                    file_hash: `${e.manifest.checksum}`,
                    file_path: `${e.diff_download.url_prefix}`,
                    diff_type: "ldiff",
                    original_version: v,
                    language: e.matching_field.slice(0, 5),
                    ...extra,
                });
            };

            packages.main.diff_tags.forEach(v => {
                if (gameDiff?.stats.hasOwnProperty(`${v}`)) {
                    dg.push({
                        file_url: `${gameDiff.manifest_download.url_prefix}/${gameDiff.manifest.id}`,
                        compressed_size: `${gameDiff.stats[v].compressed_size}`,
                        decompressed_size: `${gameDiff.stats[v].uncompressed_size}`,
                        file_hash: `${gameDiff.manifest.checksum}`,
                        file_path: `${gameDiff.diff_download.url_prefix}`,
                        diff_type: "ldiff",
                        original_version: v,
                        delete_files: [],
                    });
                }
                if (biz !== "bh3_cn") {
                    [enDiff, cnDiff, krDiff, jpDiff].forEach(e => pushDiff(e, v));
                }
                d1.manifests.filter(e => splitVoice(e) && e.stats.hasOwnProperty(`${v}`)).forEach(e => pushDiff(e, v));
            });

            data.push({
                full_game: fg, full_audio: fa, diff_game: dg, diff_audio: da,
                game_diff: (biz !== "bh3_cn") ? gameDiff?.diff_download.url_prefix || "" : "",
                en_diff: (biz !== "bh3_cn") ? enDiff?.diff_download.url_prefix || "" : "",
                cn_diff: (biz !== "bh3_cn") ? cnDiff?.diff_download.url_prefix || "" : "",
                jp_diff: (biz !== "bh3_cn") ? jpDiff?.diff_download.url_prefix || "" : "",
                kr_diff: (biz !== "bh3_cn") ? krDiff?.diff_download.url_prefix || "" : "",
                chunk_base: game.chunk_download.url_prefix,
            });
        }
    }
    return data;
}

async function formatPreload(pkgs, biz) {
    if (!pkgs.preload) return null;
    try {
        let r = await fetchBuild({...pkgs.preload, plat_app: pkgs.game_id});
        let r1 = await fetchPatchBuild({...pkgs.preload, plat_app: pkgs.game_id});
        if (r.retcode !== 0 || r1.retcode !== 0) return null;
        let pkg = await formatPackages([{...pkgs, main: pkgs.preload}], biz);
        return (pkg && pkg[0]) ? {enabled: true, version: pkgs.preload.tag, game: {full: pkg[0].full_game, diff: pkg[0].diff_game}, audio: {full: pkg[0].full_audio, diff: pkg[0].diff_audio}} : null;
    } catch (e) { return null; }
}

async function generateManifest(gameBiz) {
    let rsp = await queryHoyoPlayApis();
    if (rsp === null) throw new Error("HoYoPlay CN API query failed");

    let assets = rsp.assets.filter(e => e.game_biz === gameBiz)[0];
    let config = rsp.launch_configs.filter(e => e.game_biz === gameBiz)[0];
    let branches = rsp.branches.filter(e => e.game_biz === gameBiz);
    let cfg = GAMES[gameBiz];

    let assetcfg = {game_icon: assets.icon, game_background: assets.background, game_live_background: assets.background_video};
    let pkgs = await formatPackages(branches, gameBiz);
    let pkg = pkgs[0];
    let tag = branches[0].main.tag;

    let metadatainfo = {
        versioned_name: `${cfg.display_name.split(" ")[0]} ${tag} (国服)`,
        version: tag,
        download_mode: `${config.download_mode}`,
        game_hash: "",
        index_file: "",
        res_list_url: `${pkg.chunk_base}`,
        diff_list_url: {
            game: `${pkg.game_diff}`,
            en_us: `${pkg.en_diff}`,
            zh_cn: `${pkg.cn_diff}`,
            ja_jp: `${pkg.jp_diff}`,
            ko_kr: `${pkg.kr_diff}`,
        },
    };
    let versioninfo = {
        metadata: metadatainfo,
        assets: assetcfg,
        game: {full: pkg.full_game, diff: pkg.diff_game},
        audio: {full: pkg.full_audio, diff: pkg.diff_audio},
    };

    let gameversions = [];
    let outpath = `${__dirname}/../${gameBiz}.json`;
    if (process.argv[2] === "append" && existsSync(outpath)) {
        let data = JSON.parse(readFileSync(outpath));
        gameversions.push(versioninfo);
        data.game_versions.forEach(v => { if (v.metadata.version !== tag) gameversions.push(v); });
    } else {
        gameversions.push(versioninfo);
    }

    return {
        version: 1,
        display_name: cfg.display_name,
        biz: gameBiz,
        latest_version: tag,
        game_versions: gameversions,
        paths: {
            audio_pkg_res_dir: config.audio_pkg_res_dir,
            exe_filename: config.exe_filename,
            installation_dir: config.installation_dir,
            screenshot_dir: config.screenshot_dir,
            screenshot_dir_relative_to: "game_dir",
        },
        assets: assetcfg,
        telemetry_hosts: cfg.hosts,
        extra: {
            fps_unlock_options: cfg.fps,
            graphics_api_options: cfg.gfx,
            switches: cfg.switches,
            compat_overrides: {
                install_to_prefix: false,
                disable_protonfixes: true,
                protonfixes_id: "",
                protonfixes_store: "",
                stub_wintrust: false,
                block_first_req: false,
                proton_compat_config: cfg.compat,
                override_runner: {
                    linux: {enabled: false, runner_version: ""},
                    macos: {enabled: false, runner_version: ""},
                },
                min_runner_versions: cfg.minrun,
                winetricks_verbs: cfg.tricks,
            },
            steam_import_config: {enabled: false, steam_appid_txt: "", steam_api_dll: ""},
            preload: await formatPreload(branches[0], gameBiz),
        },
    };
}

(async () => {
    for (const biz of Object.keys(GAMES)) {
        try {
            let m = await generateManifest(biz);
            writeFileSync(`${__dirname}/../${biz}.json`, JSON.stringify(m, null, 1));
            console.log(`OK  ${biz}: v${m.latest_version} | full_pkgs=${m.game_versions[0].game.full.length} audio=${m.game_versions[0].audio.full.length} diff=${m.game_versions[0].game.diff.length} preload=${m.extra.preload ? m.extra.preload.version : "none"}`);
        } catch (e) {
            console.error(`FAIL ${biz}: ${e.message}`);
        }
    }
})();
