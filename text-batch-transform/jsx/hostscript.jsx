// Simple JSON parser for ExtendScript
var JSON_local = {
    parse: function(str) {
        try {
            return eval("(" + str + ")");
        } catch(e) {
            return {};
        }
    },
    stringify: function(obj) {
        var t = typeof (obj);
        if (t != "object" || obj === null) {
            if (t == "string") obj = '"'+obj+'"';
            return String(obj);
        } else {
            var n, v, json = [], arr = (obj && obj.constructor == Array);
            for (n in obj) {
                v = obj[n]; t = typeof(v);
                if (t == "string") v = '"'+v+'"';
                else if (t == "object" && v !== null) v = JSON_local.stringify(v);
                json.push((arr ? "" : '"' + n + '":') + String(v));
            }
            return (arr ? "[" : "{") + String(json) + (arr ? "]" : "}");
        }
    }
};

function getVideoTrackCount() {
    try {
        if (!app || !app.project) return "0";
        var seq = app.project.activeSequence;
        if (!seq) return "0";
        var vTracks = seq.videoTracks;
        if (!vTracks) return "0";
        var count = 0;
        if (vTracks.numItems !== undefined) {
            count = vTracks.numItems;
        } else {
            while (vTracks[count]) { count++; if (count > 100) break; }
        }
        return String(count);
    } catch(e) {
        return "0";
    }
}

function getValuesFromSelectedClip() {
    try {
        if (!app || !app.project) return JSON_local.stringify({ error: "プロジェクトが開かれていません。" });
        var seq = app.project.activeSequence;
        if (!seq) return JSON_local.stringify({ error: "シーケンスが選択されていません。" });

        var sel = seq.getSelection();
        if (!sel || sel.length === 0) return JSON_local.stringify({ error: "クリップが選択されていません。" });

        var clip = sel[0];
        if (!clip.components) return JSON_local.stringify({ error: "コンポーネントがありません。" });

        for (var i = 0; i < clip.components.numItems; i++) {
            var comp = clip.components[i];
            var dn = comp.displayName || "";
            // ONLY look for the Text component. Do not grab the "Motion" or "Vector Motion".
            var isText = (dn.indexOf("テキスト") !== -1 || dn.indexOf("Text") !== -1);

            if (isText && comp.properties) {
                // Find properties recursively
                var pPos = getPropertyByNameLocal(comp.properties, "位置") || getPropertyByNameLocal(comp.properties, "Position");
                var pAnc = getPropertyByNameLocal(comp.properties, "アンカーポイント") || getPropertyByNameLocal(comp.properties, "Anchor Point");
                var pSca = getPropertyByNameLocal(comp.properties, "スケール") || getPropertyByNameLocal(comp.properties, "Scale");
                var pScaW = getPropertyByNameLocal(comp.properties, "水平比率") || getPropertyByNameLocal(comp.properties, "Scale Width");
                var pRot = getPropertyByNameLocal(comp.properties, "回転") || getPropertyByNameLocal(comp.properties, "Rotation");
                var pOpa = getPropertyByNameLocal(comp.properties, "不透明度") || getPropertyByNameLocal(comp.properties, "Opacity");

                if (pPos || pAnc || pSca) {
                    var posVal = pPos ? pPos.getValue() : [0.5, 0.5];
                    var ancVal = pAnc ? pAnc.getValue() : [0, 0];
                    var scaVal = pSca ? pSca.getValue() : 100;
                    var scaWVal = pScaW ? pScaW.getValue() : 100;
                    var rotVal = pRot ? pRot.getValue() : 0;
                    var opaVal = pOpa ? pOpa.getValue() : 100;

                    // Get sequence resolution
                    var seqWidth = 1920.0;
                    var seqHeight = 1080.0;
                    try {
                        var fpArr = seq.getSettings().videoFrameSize;
                        if (fpArr && fpArr.length === 2) {
                            seqWidth = fpArr[0];
                            seqHeight = fpArr[1];
                        } else {
                             // Fallback in case getSettings isn't available
                             // Just assume 1920x1080 if we can't get it, or use sequence properties.
                             // Actually frameSizeHorizontal and frameSizeVertical exist in seq
                             if (seq.frameSizeHorizontal) seqWidth = seq.frameSizeHorizontal;
                             if (seq.frameSizeVertical) seqHeight = seq.frameSizeVertical;
                        }
                    } catch(e) {}

                    // Convert normalized values ([0...1]) to absolute pixels
                    var absPosX = posVal[0] * seqWidth;
                    var absPosY = posVal[1] * seqHeight;
                    var absAncX = ancVal[0] * seqWidth;
                    var absAncY = ancVal[1] * seqHeight;

                    return JSON_local.stringify({
                        posX: Math.round(absPosX * 10) / 10,
                        posY: Math.round(absPosY * 10) / 10,
                        ancX: Math.round(absAncX * 10) / 10,
                        ancY: Math.round(absAncY * 10) / 10,
                        scale: Math.round(scaVal * 10) / 10,
                        scaleH: Math.round(scaWVal * 10) / 10,
                        rot: Math.round(rotVal * 10) / 10,
                        opa: Math.round(opaVal * 10) / 10
                    });
                }
            }
        }
        return JSON_local.stringify({ error: "テキストまたはモーション設定が見つかりません。" });
    } catch (e) {
        return JSON_local.stringify({ error: "取得エラー: " + e.message });
    }
}

function applyCustomFix(paramsStr) {
    try {
        var params = JSON_local.parse(paramsStr);
        if (!app || !app.project) return "エラー: プロジェクトが開かれていません。";
        var seq = app.project.activeSequence;
        if (!seq) return "エラー: タイムライン（シーケンス）を選択してください。";

        var vTracks = seq.videoTracks;
        if (!vTracks) return "エラー: ビデオトラックが見つかりません。";
        
        var trackIdx = params.trackIdx;
        var trackCount = 0;
        try {
            if (vTracks.numItems !== undefined) trackCount = vTracks.numItems;
            else while(vTracks[trackCount]) { trackCount++; if(trackCount>100) break; }
        } catch(e) {}

        var seqWidth = 1920.0;
        var seqHeight = 1080.0;
        try {
            var fpArr = seq.getSettings().videoFrameSize;
            if (fpArr && fpArr.length === 2) {
                seqWidth = fpArr[0];
                seqHeight = fpArr[1];
            } else {
                 if (seq.frameSizeHorizontal) seqWidth = seq.frameSizeHorizontal;
                 if (seq.frameSizeVertical) seqHeight = seq.frameSizeVertical;
            }
        } catch(e) {}

        // Convert UI inputs (pixels) back to normalized values for ExtendScript setValue
        var targetPos = [params.px / seqWidth, params.py / seqHeight];
        var targetAnc = [params.ax / seqWidth, params.ay / seqHeight];
        var targetScale = params.s;
        var targetScaleH = params.sh;
        var targetRot = params.r;
        var targetOpa = params.o;

        var fixedCount = 0;
        var applyDebug = "";
        var clipsToMatch = []; // Store clips to modify

        // Identify target clips first, BEFORE cloning, to avoid invalidated references
        if (params.range === "selected") {
            var sel = seq.getSelection();
            if (!sel || sel.length === 0) return "エラー: クリップが選択されていません。";
            for (var s = 0; s < sel.length; s++) {
                clipsToMatch.push(sel[s]);
            }
        } else {
            if (trackIdx >= trackCount) return "エラー: 指定されたトラックが見つかりません。";
            var targetTrack = vTracks[trackIdx];
            if (!targetTrack) return "エラー: トラックの取得に失敗しました。";

            var cNum = 0;
            try { cNum = targetTrack.clips.numItems; } catch(e){}
            if (cNum === 0) return "エラー: 指定トラックにクリップがありません。";

            var seqInPoint  = seq.getInPoint();
            var seqOutPoint = seq.getOutPoint();
            var hasInOut = (seqInPoint !== undefined && seqOutPoint !== undefined && Number(seqOutPoint) > Number(seqInPoint));
            if (params.range === "inOut" && !hasInOut) {
                return "エラー: イン/アウトポイントが設定されていません。";
            }

            for (var d = 0; d < cNum; d++) {
                var clip = targetTrack.clips[d];
                if (!clip) continue;

                if (params.range === "inOut") {
                    var clipStart = Number(clip.start.seconds);
                    var clipEnd   = Number(clip.end.seconds);
                    var inSec     = Number(seqInPoint);
                    var outSec    = Number(seqOutPoint);

                    if (clipEnd <= inSec || clipStart >= outSec) {
                         continue;
                    }
                }
                clipsToMatch.push(clip);
            }
        }

        if (clipsToMatch.length === 0) {
             return "エラー: 適用対象のクリップが見つかりませんでした。";
        }

        // Create a backup sequence before modification if requested
        if (params.backup) {
            var backupSeqName = seq.name + " - バックアップ_" + new Date().getHours() + "時" + new Date().getMinutes() + "分" + new Date().getSeconds() + "秒";
            var clonedSeq = seq.clone();
            if (clonedSeq) clonedSeq.name = backupSeqName;
            app.project.activeSequence = seq; // Restore active sequence
        }

        // Apply
        for (var c = 0; c < clipsToMatch.length; c++) {
            var targetClip = clipsToMatch[c];
            var iRes = applyStaticTransformsLocal(targetClip, targetPos, targetAnc, targetScale, targetScaleH, targetRot, targetOpa);
            if (iRes.success) {
                fixedCount++;
            } else {
                applyDebug += iRes.debug;
            }
        }


        if (fixedCount > 0) {
            var msg = "更新完了: " + fixedCount + " 件のクリップに適用しました。";
            if (params.backup) {
                msg += "\n(※適用前の状態は新しいシーケンスとしてバックアップされました)";
            }
            return msg;
        } else {
            return "エラー: 適用できるテキスト設定が見つかりませんでした。\n詳細: " + applyDebug;
        }

    } catch (e) {
        return "実行エラー: " + e.message + " (Line: " + e.line + ")";
    }
}

// --- コンポーネント内の同じ名前のプロパティへ直接数値を叩き込む ---
function applyStaticTransformsLocal(clip, tPos, tAnc, scaleVal, scaleHVal, rotVal, opaVal) {
    if (!clip.components) return {success: false, debug: "No components. "};
    var success = false;
    var debugLog = "";

    for (var i = 0; i < clip.components.numItems; i++) {
        var comp = clip.components[i];
        var dn = comp.displayName || "";

        var isText = (dn.indexOf("テキスト") !== -1 || dn.indexOf("Text") !== -1);

        // ONLY update the Text component. Avoid touching Vector Motion or generic Motion.
        if (isText && comp.properties) {
            var posVal = tPos;
            var ancVal = tAnc;
            var didWork = false;

            var pPos = getPropertyByNameLocal(comp.properties, "位置") || getPropertyByNameLocal(comp.properties, "Position");
            if (pPos) { try { pPos.setValue(posVal, 1); didWork = true; } catch(e) { debugLog += "PosErr: " + e.message + " "; } }

            var pAnc = getPropertyByNameLocal(comp.properties, "アンカーポイント") || getPropertyByNameLocal(comp.properties, "Anchor Point");
            if (pAnc) { try { pAnc.setValue(ancVal, 1); didWork = true; } catch(e) { debugLog += "AncErr: " + e.message + " "; } }

            var pSca = getPropertyByNameLocal(comp.properties, "スケール") || getPropertyByNameLocal(comp.properties, "Scale");
            if (pSca) { try { pSca.setValue(scaleVal, 1); didWork = true; } catch(e) { debugLog += "ScaErr: " + e.message + " "; } }

            var pConst = getPropertyByNameLocal(comp.properties, "縦横比を固定") || getPropertyByNameLocal(comp.properties, "Constrain Proportions");
            if (pConst) {
                try {
                    var isConstrained = Math.abs(scaleVal - scaleHVal) < 0.1 ? 1 : 0;
                    pConst.setValue(isConstrained, 1);
                } catch(e) { debugLog += "ConstErr: " + e.message + " "; }
            }

            var pScaW = getPropertyByNameLocal(comp.properties, "水平比率") || getPropertyByNameLocal(comp.properties, "Scale Width");
            if (pScaW && scaleHVal !== undefined) { try { pScaW.setValue(scaleHVal, 1); didWork = true; } catch(e) { debugLog += "ScaWErr: " + e.message + " "; } }

            var pRot = getPropertyByNameLocal(comp.properties, "回転") || getPropertyByNameLocal(comp.properties, "Rotation");
            if (pRot && rotVal !== undefined) { try { pRot.setValue(rotVal, 1); didWork = true; } catch(e) { debugLog += "RotErr: " + e.message + " "; } }

            var pOpa = getPropertyByNameLocal(comp.properties, "不透明度") || getPropertyByNameLocal(comp.properties, "Opacity");
            if (pOpa && opaVal !== undefined) { try { pOpa.setValue(opaVal, 1); didWork = true; } catch(e) { debugLog += "OpaErr: " + e.message + " "; } }
            
            if (didWork) success = true;
            if (!didWork && debugLog === "") debugLog += "Props exist but none worked. ";
        } else {
            if (isText) debugLog += "Text component found but no properties. ";
        }
    }
    
    if (!success && debugLog === "") debugLog += "No text component matched. ";
    return {success: success, debug: debugLog};
}

function getPropertyByNameLocal(props, name) {
    if (!props) return null;
    for (var i = 0; i < props.numItems; i++) {
        var p = props[i];
        if (!p) continue;
        var dn = p.displayName || "";
        if (dn === name) return p;
        if (p.numItems > 0) {
            var r = getPropertyByNameLocal(p, name);
            if (r) return r;
        }
    }
    return null;
}

function testTextProps() {
    try {
        var seq = app.project.activeSequence;
        var sel = seq.getSelection();
        if (sel && sel.length > 0) {
            var clip = sel[0];
            var out = "";
            for (var i = 0; i < clip.components.numItems; i++) {
                var comp = clip.components[i];
                var dn = comp.displayName || "";
                if (dn.indexOf("テキスト") !== -1 || dn.indexOf("Text") !== -1 || dn.indexOf("Graphic") !== -1 || dn.indexOf("グラフィック") !== -1) {
                    out += "Component: " + dn + "\n";
                    if (comp.properties) {
                        for (var j = 0; j < comp.properties.numItems; j++) {
                            var prop = comp.properties[j];
                            out += "  Prop: " + (prop.displayName || "Unknown") + "\n";
                            if (prop.numItems > 0) {
                                for (var k = 0; k < prop.numItems; k++) {
                                    var p2 = prop[k];
                                    out += "    SubProp: " + (p2.displayName || "Unknown") + "\n";
                                }
                            }
                        }
                    } else {
                        out += "  No properties found for this component.\n";
                    }
                }
            }
            return out || "No Text/Graphic components found on selected clip.";
        } else {
            return "No clip selected.";
        }
    } catch (e) {
        return "Error: " + e.message;
    }
}
