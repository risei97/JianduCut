# JianduCut v0.2.0-alpha · 六网络科研版

[中文首页](README.md) · [English](README.en.md) · [日本語](README.ja.md) · [版本记录](CHANGELOG.md) · [使用许可](LICENSE)

[下载完整 ZIP，含 B3.14 和网页校核工具](https://github.com/risei97/JianduCut/releases/download/v0.2.0-alpha/JianduCut-v0.2.0-alpha.zip)

给出单面简牍图像和已有释文，程序按读序定位每个字，生成待核 XML、原位图、逐字灰度裁片和检查表。结果可能留空或错配。请人工核对断口、相邻字、字序和残笔。图像和释文均留在本机。

**李晟（risei97）　仅限非商业科研，使用必须注明来源。**

## 从下载到切字

完整包已经包含全部推理代码和权重。GitHub 的 `Source code`、`Code → Download ZIP` 和普通克隆只含网页版、科研入口及文档。请从上方完整包开始。解压后的目录应同时有 `index.html`、`research.py`、`requirements.txt` 和 `research/简牍试切/`。保留模型目录的文件名、层级和换行，在目录外保存材料和结果。

在解压后的根目录打开终端。以下命令适用于 macOS 的标准 Python 3 虚拟环境。实测环境为 Apple 芯片 Mac、Python 3.9.6 和 CPU。安装依赖时需要访问软件包源，之后运行可离线。其他系统和版本尚未全面测试。

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -B research.py --check
```

自检会核对 241 个原始文件并执行模型、释文字位和裁片测试。出现「自检通过」后再处理实际材料。操作系统若解压出乱码，请换用支持 UTF-8 的解压工具。请勿用 `-O` 关闭断言。

### 切一面

下方路径均为占位示例。请换成自己具有使用权限的图版和对应释文文件。每次运行使用尚不存在的结果目录，上一级目录应存在。

```sh
python -B research.py --review --image materials/01.jpg --txt materials/01.txt --id 01 --out result-01
```

也可使用 `--text` 直接给出已校订文字。使用 UTF-8，按读序排列。`□` 占一位并留空，`〼` 仅记录断裂。换行或竖线分段。不同释读请分开运行。

### 批量切字

```sh
python -B research.py --review --table materials/input.tsv --out result-batch
python -B research.py --verify result-batch/待核
```

TSV 或 CSV 表头依次为「简号」「图像」「释文」。图像文件名相对于表格所在目录。若用同名的图像与 `.txt` 文件，可将 `--table materials/input.tsv` 换为 `--folder materials`。不得重复输入同一幅图。简号按文本保存，避免末尾的零被删除。

### 核对和继续编辑

1. 打开 `result-01/待核/核对.html`，先检查整面读序和缺框。再看各编号子目录里的 `待核.xml`、`原位.png` 和 `原裁/`。`CITATION.txt` 位于结果根目录。
2. 要手动改框，打开本版 `index.html`，先载入**同一份原始图像**，再点「读入待核 XML」，选择该面对应的 `待核.xml`。图版及释文出处栏可选填。
3. 网页导出使用浏览器解码的原图颜色，B3.14 原裁为灰度。请分开保留两份结果。网页重新导出时会省略部分模型专用字段，普通 VOC、含未支持私用码的释文及超出网页图像上限的材料可能无法导入。

## 模型与局限

- 发布版本为 JianduCut **v0.2.0-alpha**，推理引擎为 **B3.14**。核心为三组定位网络 `d043 / d107 / d271` 和三组字形网络 `g043 / g107 / g271`。完整包保留原有模型、字形统计、字序配对、边界与版式处理及校验清单。启动器校验后调用原始 `run314.py`，默认使用常规模式。`--candidate` 仅供研究比较。
- 任务是按给定释文赋框。释文不一致、并行小字、破损、长空白和密集表格都可能导致漏框或错序。无释文识字和整页自动分简超出本次发布范围。请逐面核查，所有自动训练和书手分析资格标记均为 0。
- 完整包中 `research/简牍试切/B3.14使用说明.md` 说明更多参数。子目录保留的历史说明记录对应阶段的试验，分母与参照各异，不能当作本版在新材料上的准确率。
- 本次发布包含可离线运行的完整推理程序。训练数据、原始图版、单字裁片、逐简释文、原标注、研究日志和内部评测集均未随附。

## 材料来源

- 六网络的定位和字形训练使用 Yiran Liu 等的 [DeepJiandu 数据集](https://doi.org/10.57760/sciencedb.08560)，Science Data Bank，2025。参见 [Scientific Data 12, 398](https://doi.org/10.1038/s41597-025-04716-3)。所用模型为本项目训练的参数。
- 居延汉简相关的模型调整与核查使用中央研究院歷史語言研究所、數位文化中心[「簡牘字典—史語所藏居延漢簡資料庫」](https://wcd-ihp.ascdc.sinica.edu.tw/woodslip/)的开发资料。此次本地回归检查用简号 185.27、185.7、145.11。见[著作权声明](https://wcd-ihp.ascdc.sinica.edu.tw/woodslip/terms.html)及各件标示。
- 部分释文比对参考张俊民《居延漢簡釋文合校》。请自行取得获准使用的材料，并遵循原发布者对材料和引用的要求。上述机构及作者未为本软件背书。

## 引用

[许可](LICENSE)适用于作者有权许可的程序、模型权重、参数和文档。非商业科研使用、修改及分享须保留署名和许可。每次使用请在研究记录中注明下列来源，并在使用本工具的论文、报告、演示或数据说明中列出。使用修改版须说明改动。商业使用未获授权。

> 李晟（risei97）. JianduCut · 简牍释文辅助切字与校核工具. v0.2.0-alpha（B3.14）. https://github.com/risei97/JianduCut
