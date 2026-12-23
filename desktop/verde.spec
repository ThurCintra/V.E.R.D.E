# PyInstaller: gera dist/VERDE/ com o VERDE.exe e a pasta _internal/ (Python, PyTorch, modelos e a interface).
# O instalador (desktop/verde.iss) empacota essa pasta.
#
#     pyinstaller desktop/verde.spec --noconfirm
#
# Pasta (onedir) em vez de um .exe único: com o PyTorch, um arquivo só teria ~1 GB para descompactar a cada
# abertura. Antes de gerar, deixe em models/ os pesos que devem ir no pacote (o workflow do GitHub faz isso):
#     python scripts/download_model.py
#     python -c "from src.open_vocab import build_vocabulary_model; build_vocabulary_model('yolo-world')"
from pathlib import Path

from PyInstaller.utils.hooks import collect_data_files, collect_dynamic_libs, collect_submodules, copy_metadata

ROOT = Path(SPECPATH).resolve().parent

# O que vai no pacote como arquivo: a interface já compilada (web/out, de `npm run build` na pasta web), a
# foto de exemplo e os modelos prontos. O modelo base do YOLO-World não vai: o
# verde_yoloworld.pt já tem o vocabulário e roda sem ele.
SKIP_MODELS = {"yolov8s-worldv2.pt", "yoloe-11s-seg.pt"}
datas = [
    (str(ROOT / "web" / "out"), "web/out"),
    (str(ROOT / "data" / "mesa_garrafas_banana.jpg"), "data"),
]
# Os pesos-base de classificação (yolo11s-cls.pt…) só servem para treinar o material_cls.pt: também ficam de fora
datas += [(str(p), "models") for p in (ROOT / "models").glob("*.pt")
          if p.name not in SKIP_MODELS and not p.name.endswith("-cls.pt")]

# O classificador top (src/material_top.py), já convertido, se estiver instalado em models/ na hora de gerar
datas += [(str(ROOT / "models" / "material_top" / f), "models/material_top") for f in ("base.xml", "base.bin", "cabeca.npz")
          if (ROOT / "models" / "material_top" / f).is_file()]
datas += collect_data_files("openvino")
datas += collect_data_files("ultralytics")  # cfg/*.yaml dos modelos e do rastreador
datas += collect_data_files("trackers")
datas += collect_data_files("fpdf")  # fontes do relatório em PDF
try:  # fusos horários do zoneinfo: o Windows não tem a base no sistema (no Linux/Mac, tzdata é opcional)
    datas += collect_data_files("tzdata")
except Exception:
    pass
# Pacotes que leem a própria versão com importlib.metadata
for pkg in ("fastapi", "starlette", "uvicorn", "ultralytics", "torch", "torchvision", "numpy", "pandas", "tqdm", "requests", "packaging",
            "filelock", "regex", "pyyaml", "safetensors", "tokenizers", "huggingface-hub", "transformers", "timm",
            "supervision", "trackers", "fpdf2", "google-genai"):
    try:
        datas += copy_metadata(pkg)
    except Exception:  # pacote opcional não instalado
        pass

# O torchvision novo carrega a extensão C (_C_stable.so / _C.pyd, com o operador nms) pelo caminho do arquivo, sem
# import: o PyInstaller não a encontra sozinho
import torchvision  # noqa: E402

binaries = [(str(p), "torchvision") for p in Path(torchvision.__file__).parent.iterdir()
            if p.suffix in (".so", ".pyd", ".dll")]
binaries += collect_dynamic_libs("openvino")  # os plugins (CPU, leitor de IR) são carregados pelo nome, sem import

# Todos os módulos de src/ pelo nome do arquivo (collect_submodules não acha o pacote src durante o build), para o
# PyInstaller seguir também as dependências deles
hiddenimports = (
    [f"src.{p.stem}" for p in (ROOT / "src").glob("*.py") if p.stem != "__init__"]
    + ["tzdata", "multipart"]
    + collect_submodules("uvicorn")
)

a = Analysis(
    [str(ROOT / "desktop" / "verde.py")],
    pathex=[str(ROOT)],
    binaries=binaries,
    datas=datas,
    hiddenimports=hiddenimports,
    excludes=["tkinter", "matplotlib.tests", "IPython", "jupyter", "notebook", "pytest", "tensorboard"],
    noarchive=False,
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name="VERDE",
    icon=str(ROOT / "desktop" / "verde.ico"),
    console=False,  # aplicativo de janela: as mensagens vão para %LOCALAPPDATA%\VERDE\verde.log
    upx=False,
)
coll = COLLECT(exe, a.binaries, a.datas, name="VERDE", upx=False)
