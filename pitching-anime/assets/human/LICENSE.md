# 人物模型的來源與授權

這個資料夾的檔案由 `tools/build_human.py` 產生，原始素材全部來自 MakeHuman 社群：

| 內容 | 來源 | 授權 |
| --- | --- | --- |
| 基礎人體網格、體型與表情的形變資料、骨架與蒙皮權重 | [MPFB2](https://github.com/makehumancommunity/mpfb2)（`src/mpfb/data`） | CC0 1.0（見該專案 `LICENSE.ASSETS.md`） |
| 皮膚、眼睛、眉毛、睫毛、頭髮、上衣、短褲、球鞋的網格與貼圖 | MakeHuman 官方素材（經 [makehuman-js/makehuman-data](https://github.com/makehuman-js/makehuman-data) 鏡像取得） | MakeHuman 官方素材自 1.1 版起以 CC0 1.0 釋出 |

球帽、頭盔、捕手護具、球衣與長褲的版型、背號、襪子、球鞋細節都是本專案自己做的，不使用任何真實球隊的隊徽或隊名。

人物是用通用的體型參數產生的原創角色，不是任何真實人物的肖像。

## 球鞋

`human.bin` 裡的球鞋網格與 `shoe_mask.jpg`、`shoe_orm.jpg`、`shoe_normal.jpg` 改自 **MaterialsVariantsShoe**（© 2021 Shopify，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)），來源：[Khronos glTF Sample Assets](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/MaterialsVariantsShoe)。
修改內容：重新配色、抹掉原本的標誌與文字、加上鞋釘、左右鏡射、綁上骨架。
