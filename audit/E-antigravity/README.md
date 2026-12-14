# 玉皇宮 Phase 1｜Round E 視覺精修驗收報告（Antigravity 接手版）

## 一、快速回復至 GPT-6.3 版本（一鍵還原）

本次修改前已完整備份 GPT-6.3 最新原始碼至：
- `D:\Tianxin-temple-test2\audit\backup-gpt63-before-roundE.zip`

若欲完整還原回 GPT-6.3 的版本，請在 PowerShell 執行以下指令後重新建置：

```powershell
Expand-Archive -Path "D:\Tianxin-temple-test2\audit\backup-gpt63-before-roundE.zip" -DestinationPath "D:\Tianxin-temple-test2" -Force
npm --prefix "D:\Tianxin-temple-test2" run build
```

---

## 二、本次修改範圍（僅 4 支檔案，完全保留 GPT-6.3 架構與鎖定鏡頭）

1. `src/scene/BookScene.ts`
   - 背景桌面色由 `#f1e8d6` 微調為與原圖棚拍桌面一致的暖亞麻米色 `#e8dfd0`，讓暖米白書頁自然跳出。
   - 重新平衡三燈棚拍光比：`HemisphereLight` 由 `1.38` 調降為 `0.94`、右側補光由 `0.65` 調降為 `0.34`，主光 `DirectionalLight` 調整至左前上方 `(-18, 30, 20)` 強度 `1.62` 並強化軟陰影半徑與偏移，改善原先陰影被洗淡、畫面偏平的問題。
2. `src/scene/builders/BookBaseBuilder.ts`
   - 於精裝書封正下方（`y = -0.66`）新增柔和棚拍桌面落地陰影（`userData.ignoreBounds = true`，不影響 Bounding Box 統計）。
   - 於書頁中央書脊（`x = 0`）新增平滑漸層書溝凹折陰影，強化攤開立體書的實體厚度感。
3. `src/scene/builders/FoliageBuilder.ts`
   - 將紙雕樹葉材質 `emissive` 由 `#565453` 調降為 `#1c1714`，解除原先樹冠自發光導致的平面感，讓定向日光與多層樹冠陰影自然雕塑立體剪紙層次。
   - 同步微調楓紅、暖橙、金黃銀杏、松柏色階，使其更貼近原圖溫潤沉穩的卡紙色彩。
4. `src/scene/materials.ts`
   - 微深青瓦與金瓦溝槽暗部對比、加深書頁側邊（`#d8c5a3`）與精裝書封／書脊色階，強化紙雕厚邊與屋瓦節奏。

---

## 三、實測效能與建置結果

- **TypeScript + Vite 建置**：`tsc --noEmit && vite build` 通過（0 errors）。
- **Console / Page Errors**：`0`
- **2048 × 1152 桌面渲染數據**（無頭 Chrome SwiftShader 軟體渲染環境）：
  - 首頁 UI 顯示時間（UI FCP）：`2084 ms`（手機 `92 ms`）
  - 完整 3D 場景就緒時間：`8560 ms`（手機 `912 ms`）
  - Draw Calls：`317`
  - Triangle Count：`127,639`
  - Geometries / Textures：`251` / `55`
  - FPS（SwiftShader CPU 軟體渲染）：`1.4 FPS`（實機 GPU 請於本機瀏覽器開啟 `http://127.0.0.1:4173/` 檢視）

---

## 四、誠實驗收狀態對照

| 驗收項目 | 狀態 | 說明 |
|---|---|---|
| 整體構圖與鏡頭對齊（2048×1152） | **已達標** | 延續 GPT-6.3 鎖定鏡頭與 2.6 px 對齊精度，`overlay.png` 與原圖輪廓高度吻合 |
| 光影立體感與紙雕軟投影 | **已達標** | 建築、宮牆、樹木與書封底部均已呈現自然的暖灰褐棚拍柔影 |
| 立體書底板、書脊與桌面落地影 | **已達標** | 書封下落地柔影、多層紙頁厚邊與中央書脊凹溝明顯立體 |
| 秋季樹木卡紙層次 | **已達標** | 取消過度自發光後，楓紅／銀杏／橙秋／松柏多層紙片陰影顯著提升 |
| 昇龍觀音與金龍（2.5D 分層紙雕） | **部分達標** | 正面標準視角還原度極高；因採 2.5D 分層紙片，大角度側視仍具紙片感 |
| 建築微細手繪筆觸（屋脊微雕龍紋等） | **受技術限制** | 即時 3D 程序化幾何受面數與效能限制，無法與 AI 靜態繪圖逐像素一致 |
| 手機版（390×844）全貌入鏡 | **部分達標** | 整本書完整入鏡無裁切，但因 16:9 寬景置於直式螢幕，上下留白較多、細節偏小 |

## 五、驗收檔案位置

- 原圖：`audit/reference.webp`
- 修前（GPT-6.3）：`audit/E-dot/desktop.png`
- 修後（Antigravity Round E）：`audit/E-antigravity/desktop.png`
- 50% 疊圖：`audit/E-antigravity/overlay.png`
- 手機全貌（390×844）：`audit/E-antigravity/mobile.png`
- 數據報表：`audit/E-antigravity/metrics.json`
