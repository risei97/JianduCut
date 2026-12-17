# JianduCut

[中文](README.md) · [日本語](README.ja.md) · [Web ZIP](https://github.com/risei97/JianduCut/archive/refs/tags/v0.2.0-alpha.zip) · [License](LICENSE)

**李晟 (risei97) · v0.2.0-alpha · Non-commercial research only. Attribution required.**

Review individual characters on Chinese bamboo and wooden slips against a supplied transcription. Files stay on your device. The interface supports Chinese, Japanese and English.

## New in v0.2 · B3.14 research workflow

**[Download the complete ZIP](https://github.com/risei97/JianduCut/releases/download/v0.2.0-alpha/JianduCut-v0.2.0-alpha.zip)** · [Guide and sources](RESEARCH.md) · [Changes](CHANGELOG.md)

The full package includes the browser tool and all offline inference code, three localization networks, three glyph networks and auxiliary parameters. The web ZIP, default GitHub source archives and clones omit the model files. For model inference, extract the full package. In a Python virtual environment at its root, run the commands below. Supply your own local file paths and a new output directory. Tested on an Apple silicon Mac with Python 3.9.6 and CPU inference.

```sh
python -m pip install -r requirements.txt
python -B research.py --check
python -B research.py --review --image materials/01.jpg --txt materials/01.txt --out result-01
```

For batch work, replace `--image … --txt …` with `--folder materials` for matching image and text files. Review `result-01/待核/核对.html`. To edit boxes, open the original image in the browser tool and load the corresponding `待核.xml`. Keep the original model output. Cite JianduCut v0.2.0-alpha and B3.14 when using the research engine. The license applies to the author's code and model weights.

## Browser workflow

1. Extract the entire ZIP and open `index.html` in a recent desktop browser. Choose English in the header. No server, model downloads or packages are needed.
2. Open a correctly oriented image of one slip face. The image ID and source fields are optional. Enter a transcription in reading order. Use `□` for one unidentified character and `〼` for a fracture without a character position. A newline or vertical bar separates segments.
3. For one vertical column, check the dashed area. Use **Area** to draw a tighter rectangle around the text and exclude rulers. Click **Propose boxes**. For multiple segments, choose **Manual**, select a character and draw its box.
4. Check each crop against the image. Drag a box or its corners, redraw it, or clear an uncertain box. Arrow keys navigate, Delete clears and Ctrl / ⌘ Z undoes. Export before starting over or closing the page.
5. **Export ZIP** saves `review.xml`, `slots.tsv`, numbered PNG crops for boxed positions, `CITATION.txt` and `SHA256SUMS`. To resume, open the original image and load the extracted XML. The original image is not included.

A matched B3.14 review XML with explicit character indices and SHA-256 digests can also be imported. Keep the original XML as some specialized fields are omitted on export. Generic VOC XML has no guaranteed reading order and is not supported. Character positions are one-based Unicode code points. Boxes start at zero with exclusive right and bottom bounds. Crops use browser-decoded pixels at their original size, with transparency composited on white.

## Scope

This preview uses local contrast and dynamic programming to propose horizontal cuts. It needs a supplied reading and works best with a single evenly spaced column. Check stroke boundaries, unusual gaps, damage and adjacent characters by hand. The browser runs without weights. Neither download contains manuscript images, original annotations or evaluation sets. No model accuracy claim applies to this preview. All crops are for review only.

PNG, JPEG, BMP or WebP, up to 64 MiB and 12 MP per image, 16,384 pixels per side and 32 MP in total crops. Up to 384 slots, 24 segments and 4,096 code points. For development, run `node --test test.cjs` with Node.js 20+.

## Sources and citation

We checked file handling locally with slip 221.30 from the [IHP and ASCDC Wooden Slips Character Dictionary, Academia Sinica](https://wcd-ihp.ascdc.sinica.edu.tw/woodslip/) ([terms](https://wcd-ihp.ascdc.sinica.edu.tw/woodslip/terms.html)) and `train/1001.bmp` from Yiran Liu et al., [DeepJiandu](https://doi.org/10.57760/sciencedb.08560), Science Data Bank (2025), [Scientific Data 12, 398](https://doi.org/10.1038/s41597-025-04716-3). Neither image is distributed. Exact file hashes can prefill editable credits. Obtain and cite your sources according to their own terms.

Use, modification and sharing are permitted for non-commercial research subject to the [license](LICENSE). Commercial use is prohibited. Record the following credit when using the software and include it in publications, presentations and shared results. Give the version or commit actually used and describe any modifications.

> 李晟 (risei97). JianduCut. v0.2.0-alpha. [https://github.com/risei97/JianduCut](https://github.com/risei97/JianduCut)
