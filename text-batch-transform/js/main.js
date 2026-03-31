var csInterface = new CSInterface();

// UI Elements
var btnApply = document.getElementById("btn-apply");
var btnGetSelected = document.getElementById("btn-get-selected");
var presetSel = document.getElementById("preset-sel");
var btnSavePreset = document.getElementById("btn-save-preset");
var btnDelPreset = document.getElementById("btn-del-preset");

var valPosX = document.getElementById("val-pos-x");
var valPosY = document.getElementById("val-pos-y");
var valAncX = document.getElementById("val-anc-x");
var valAncY = document.getElementById("val-anc-y");
var valScale = document.getElementById("val-scale");
var valHScale = document.getElementById("val-hscale");
var valRot = document.getElementById("val-rot");
var valOpa = document.getElementById("val-opa");

// Initialize presets
function loadPresets() {
    // Clear custom presets first
    var options = presetSel.options;
    for (var i = options.length - 1; i >= 0; i--) {
        if (options[i].value !== "") {
            presetSel.remove(i);
        }
    }

    var customPresets = JSON.parse(localStorage.getItem("textBatchPresets") || "{}");
    for (var name in customPresets) {
        var opt = document.createElement("option");
        opt.value = "custom_" + name;
        opt.text = name;
        presetSel.add(opt);
    }
}
loadPresets();

// Handle Preset Selection
presetSel.addEventListener("change", function() {
    var val = presetSel.value;
    if (!val) return;

    var vals = null;
    if (val.startsWith("custom_")) {
        var name = val.substring(7);
        var customPresets = JSON.parse(localStorage.getItem("textBatchPresets") || "{}");
        vals = customPresets[name];
    }

    if (vals) {
        valPosX.value = vals.px;
        valPosY.value = vals.py;
        valAncX.value = vals.ax;
        valAncY.value = vals.ay;
        valScale.value = vals.s;
        valHScale.value = vals.sh !== undefined ? vals.sh : "";
        valRot.value = vals.r !== undefined ? vals.r : "";
        valOpa.value = vals.o !== undefined ? vals.o : "";
    }
});

// Save Preset
btnSavePreset.addEventListener("click", function() {
    var name = prompt("プリセット名を入力してください:");
    if (!name) return;

    if (name === "") {
        alert("その名前は使用できません。");
        return;
    }

    var customPresets = JSON.parse(localStorage.getItem("textBatchPresets") || "{}");
    customPresets[name] = {
        px: parseFloat(valPosX.value) || 0,
        py: parseFloat(valPosY.value) || 0,
        ax: parseFloat(valAncX.value) || 0,
        ay: parseFloat(valAncY.value) || 0,
        s: parseFloat(valScale.value) || 100,
        sh: parseFloat(valHScale.value) || 100,
        r: parseFloat(valRot.value) || 0,
        o: parseFloat(valOpa.value) || 100
    };

    localStorage.setItem("textBatchPresets", JSON.stringify(customPresets));
    loadPresets();
    presetSel.value = "custom_" + name;
    showNotification("保存しました", false);
});

// Delete Preset
btnDelPreset.addEventListener("click", function() {
    var val = presetSel.value;
    if (!val || !val.startsWith("custom_")) {
        alert("削除できるのはカスタムプリセットのみです。");
        return;
    }

    var name = val.substring(7);
    if (confirm("プリセット「" + name + "」を削除しますか？")) {
        var customPresets = JSON.parse(localStorage.getItem("textBatchPresets") || "{}");
        delete customPresets[name];
        localStorage.setItem("textBatchPresets", JSON.stringify(customPresets));
        presetSel.value = "";
        loadPresets();
        showNotification("削除しました", false);
    }
});

// Refresh track list
function refreshTracks() {
    csInterface.evalScript('getVideoTrackCount()', function(result) {
        var count = parseInt(result) || 0;
        if (count === 0) return;
        var sel = document.getElementById("track-num");
        var currentVal = sel.value;
        sel.innerHTML = "";
        for (var i = 1; i <= count; i++) {
            var opt = document.createElement("option");
            opt.value = String(i);
            opt.text = "V" + i;
            if (String(i) === currentVal) opt.selected = true;
            sel.add(opt);
        }
        // デフォルト選択が消えた場合はV1に戻す
        if (!sel.value) sel.value = "1";
    });
}

document.getElementById("btn-refresh-tracks").addEventListener("click", refreshTracks);

var btnDebugDump = document.getElementById("btn-debug-dump");
if (btnDebugDump) {
    btnDebugDump.addEventListener("click", function() {
        csInterface.evalScript('testTextProps()', function(res) {
            console.log(res);
            alert("Debug:\n" + res);
        });
    });
}

// Get from Selected
btnGetSelected.addEventListener("click", function() {
    btnGetSelected.innerText = "取得中...";
    csInterface.evalScript('getValuesFromSelectedClip()', function(result) {
        btnGetSelected.innerText = "選択クリップから取得";
        try {
            var data = JSON.parse(result);
            if (data.error) {
                showNotification(data.error, true);
            } else {
                valPosX.value = data.posX;
                valPosY.value = data.posY;
                valAncX.value = data.ancX;
                valAncY.value = data.ancY;
                valScale.value = data.scale;
                valHScale.value = data.scaleH !== undefined ? data.scaleH : 100;
                valRot.value = data.rot !== undefined ? data.rot : 0;
                valOpa.value = data.opa !== undefined ? data.opa : 100;
                showNotification("値を取得しました", false);
            }
        } catch(e) {
            showNotification("取得に失敗しました", true);
        }
    });
});

// Apply Fix
btnApply.addEventListener("click", function() {
    btnApply.innerText = "実行中...";
    btnApply.style.opacity = "0.7";

    var targetRange = document.querySelector('input[name="target-range"]:checked').value;
    var trackNumVal = document.getElementById("track-num").value || "2";
    var doBackup = document.getElementById("chk-backup").checked;

    var px = parseFloat(valPosX.value);
    var py = parseFloat(valPosY.value);
    var ax = parseFloat(valAncX.value);
    var ay = parseFloat(valAncY.value);
    var s = parseFloat(valScale.value);
    var sh = parseFloat(valHScale.value);
    var r = parseFloat(valRot.value);
    var o = parseFloat(valOpa.value);

    // Validate main inputs
    if (isNaN(px) || isNaN(py) || isNaN(ax) || isNaN(ay) || isNaN(s)) {
        showNotification("数値を入力してください", true);
        btnApply.innerText = "適 用";
        btnApply.style.opacity = "1";
        return;
    }

    // Pass data as JSON string to ExtendScript
    var params = JSON.stringify({
        range: targetRange,
        trackIdx: parseInt(trackNumVal) - 1,
        px: px, py: py, ax: ax, ay: ay, 
        s: s, 
        sh: isNaN(sh) ? s : sh, 
        r: isNaN(r) ? 0 : r, 
        o: isNaN(o) ? 100 : o,
        backup: doBackup
    });

    // Escape for evalScript string argument
    params = params.replace(/"/g, '\\"');

    csInterface.evalScript('applyCustomFix("' + params + '")', function(result) {
        if (result && result.indexOf("エラー") !== -1 || result.indexOf("失敗") !== -1) {
            showNotification(result, true);
        } else {
            showNotification("修正完了", false);
        }
        btnApply.innerText = "適 用";
        btnApply.style.opacity = "1";
    });
});

// --- トースト通知機能 ---
var notifyTimeout;
function showNotification(msg, isError) {
    var notif = document.getElementById("notification");
    var notifText = document.getElementById("notification-text");
    
    notifText.innerText = msg;
    
    if (isError) {
        notif.classList.add("error");
    } else {
        notif.classList.remove("error");
    }
    
    // 表示
    notif.classList.remove("hidden");
    
    // タイマーリセット (エラーは少し長く残す、バックアップ通知も少し長め)
    var timeoutDuration = isError || msg.indexOf("バックアップ") !== -1 ? 4000 : 2000;
    clearTimeout(notifyTimeout);
    notifyTimeout = setTimeout(function() {
        notif.classList.add("hidden");
    }, timeoutDuration);
}

// クリックで手動消去
document.getElementById("notification").addEventListener("click", function() {
    this.classList.add("hidden");
});
