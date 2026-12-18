"""GGUF-Manager —— GGUF 模型管理器。

版本唯一来源：本文件的 4 个字段。main.py 的 OpenAPI title、Web 页脚、
User-Agent、Docker 镜像 tag、Compose 镜像名全部从这里派生——
版本信息不散落到其他任何文件，构建/运行期均从本文件读取。

发版规则：测试版 __version__ 保持最后一个正式版号不变，仅递增 __test_sequence__；
只有明确发布正式版时才更新 __version__，并把 __release_status__ 置为 formal、
__test_sequence__ 归 0，清除测试标识与测试记录。
"""

__version__ = "1.5.0"
__release_status__ = "formal"
__test_sequence__ = 0
__docker_tag__ = "1.5.0"


def version_display() -> str:
    """
    版本显示串（Web 页脚 / /api/version / /api/config 共用）。

    测试版带测试序号（Vx.x.x-Tx 形式），正式版为纯版本号——
    页面上看到的版本号与版本文件的四个字段完全一致，不另设显示来源。
    """
    if __release_status__ == "test":
        return f"{__version__}-T{__test_sequence__}"
    return __version__
