# 科研工具独立发布

在主站引入只读入口后，每次发布只切换工具清单。主站与四个物种库继续沿用原有构建。初始目录为空时站内不会出现新卡片。公开包可以被下载，请仅使用团队已审阅的程序、数据和图片。发布时 JavaScript 与主站同源，会获得同源网页权限。包格式校验不能判断脚本是否可信。禁止将管理面板反向代理到公网。

## 电脑端操作

已配置 SSH 别名 algae-server 的管理电脑可以在终端运行以下命令。会话结束时按 Ctrl+C。

```sh
ssh -T -o ExitOnForwardFailure=yes -L 127.0.0.1:9317:127.0.0.1:9317 -L 127.0.0.1:9318:127.0.0.1:9318 algae-server "python3 -u -B /srv/algae-atlas/current/ops/toolbox/desk.py --root /srv/algae-atlas/toolbox"
```

1. 打开终端本次显示的本机管理地址，保密其中的临时令牌。面板与预览分别只在服务器回环地址的 9317、9318 端口运行。使用有权维护独立目录的账号，无需网站管理密码。
2. 选择“导入发布包”，查看修改、新增、沿用和移除的文件。暂存不改变公开版本。
3. 打开预览，核对数据公开范围、双语介绍、主要操作与导出。预览使用独立来源，浏览器本地存档与官网分开。
4. 点击“发布此版本”并确认。打开生物饵料栏目或站内搜索验证。旧标签页刷新后读取新版本。
5. 如有问题，点回退或重新发布历史版本。首次上线可用“撤下工具”。历史文件保留，已下载的资料无法收回。面板不会删除旧文件。定期将整个独立目录连同清单一起备份。

本机演练可在仓库根目录运行 `python3 -B ops/toolbox/desk.py --root /tmp/algae-tools-test --open`。请确保正式站目录与演练目录分开。只用团队信任的工具包，先核对源码和许可。管理面板无常驻服务和公网写入接口。

## 生成完整包和增量包

请用 Python 3.10 或更高版本。在仓库根目录执行，写入新的文件名。示例包只包含审定的网页、样式、程序和数据。初次发布和更新均不要求在仓库里存放新 ZIP。

```sh
python3 -B ops/toolbox/publish.py pack tool-releases/feed-formulator feed-3.0.0.zip
python3 -B ops/toolbox/publish.py inspect feed-3.0.0.zip
# 从已修改内容并递增版本号的新目录生成差异包
python3 -B ops/toolbox/publish.py pack next-version feed-3.0.1.zip --since feed-3.0.0.zip
```

源目录平铺。参照示例 tool.json 选择 feeds、resources 或 learning，填写双语标题和说明。slug 以小写英文字母开头，其余使用小写英文字母、数字和短横线，总长最多 48。三段数字版本不可覆盖。入口 index.html 用相对路径引用包内脚本及样式，不可内嵌脚本、事件或 base。单包最多 128 个文件、解压后 64 MiB，页面最多 1 MiB，其他文件各最多 16 MiB。增量包仅包含清单和变化文件，服务器必须留有同一工具的相应基线。单独更新不触发主站的代码检查和重启。

## 运维与测试

Next 进程只读 /srv/algae-atlas/toolbox，可设 ALGAE_TOOLBOX_DIR 指向其他绝对路径。目录应由受信任的发布账号写入，网站账号只读，保持与主站发布目录分离，不得置于 public 下。每个请求按 registry.json 中的生效版本读取文件并验证内容摘要。已切换的旧版本资源仍能为先前打开的页面加载，暂存版本和停用工具没有公开入口。栏目和搜索动态读取 /toolbox/registry。独立站点地图 /toolbox/sitemap.xml 收录工具本体的中文规范地址。英文栏目注明计算器界面为中文。

```sh
python3 -B ops/toolbox/test_publish.py
npm run build:next
python3 -B ops/toolbox/test_http.py
```

命令行也可传入 `--root /srv/algae-atlas/toolbox` 后接 stage 包名、activate 标识 版本、status、rollback 标识或 disable 标识。操作按工具串行写入同一清单，使用原子替换。回退整个主站前应先记录工具版本。此前无入口的主站版本会忽略工具目录，恢复兼容版本后工具将重新可见。

## 饲料计算器

网站示例有 16 条原料（9 条含文献数据，7 条教学模拟），部分缺测成分另有教学假设，价格为演示值。严格模式排除模拟与估算。体氨基酸组成仅作比较参考。个人离线版的 128 条原料没有随网站发布。在“饲料原料库”中点“导入原料”选择原始 V3 HTML 或导出的原料 JSON，再按需恢复个人备份。HTML 仅按文本读取，不执行其中的脚本。配方和导入的记录只在浏览器本地处理，迁移设备或清除缓存前请先导出。
