---
{
  "title": "PS5 远程游玩在家能连，出门连不上怎么办",
  "description": "按待机唤醒、外部 Wi-Fi 和移动数据的顺序排查 PS5 远程游玩连接失败，并记录错误以便求助。",
  "language": "zh-CN",
  "translationKey": "2026-12-19-ps5-remote-play-outside",
  "routeSlug": "2026-12-19-ps5-remote-play-outside",
  "kind": "post",
  "publishedAt": "2026-12-19T18:26:49+09:00",
  "categories": [
    "tips"
  ],
  "tags": [
    "hardware"
  ],
  "reviewedAt": "2026-12-19",
  "reviewStatus": "source-audited",
  "reviewScope": "2026 年 12 月 19 日对照 Sony PlayStation 官方支持文档核查了菜单和连接条件。未使用 PS5、手机或路由器实测连接或复现错误。",
  "reviewSources": [
    "https://www.playstation.com/zh-hans-cn/support/games/playstation-remote-play-on-mobile-devices/",
    "https://www.playstation.com/zh-hans-cn/support/games/ps4-remote-play-connection-troubleshooting/",
    "https://www.playstation.com/zh-hans-cn/support/error-codes/ps5/nw-102308-4/",
    "https://status.playstation.com/"
  ]
}
---

如果在家用 Wi-Fi 能看到 PS5 画面，出门后却连不上，先确认 **PS5 能否从待机模式唤醒**。接着用同一台设备和同一个账号测试两个外部网络，就能缩小排查范围。安装和首次连接请参阅 [11 月 30 日的 PS5 远程游玩指南](/zh-CN/posts/2026-11-30-ps5-remote-play-guide/)。

![在家能连但外出连接失败时，先测试待机唤醒，再比较两个外部网络，根据结果记录并求助的流程](/assets/img/architecture/2026-12-19-ps5-remote-play-outside-zh-CN.svg)

图中列出了在家中 Wi-Fi 连接成功后仍遇到问题的分支。具体报错和两个外部网络均能连接时的处理见下文。

## 先检查待机模式

在 PS5 开机时用家中 Wi-Fi 连接，再断开远程游玩，让 PS5 进入待机模式，用同一台设备重新连接。如果只有开机时能连，请在 **设定 → 系统 → 省电 → 待机模式中可使用的功能**中检查**与互联网保持连接**和**启动可通过网络打开PS5**。完全关机的 PS5 无法用此方式唤醒。如果已经出门且无法确认主机状态，先暂停，回家后再检查。 [PlayStation 移动设备设置](https://www.playstation.com/zh-hans-cn/support/games/playstation-remote-play-on-mobile-devices/)

## 比较两个外部网络

保持 PS5 电源状态和账号不变，用有权使用的外部 Wi-Fi 和手机移动数据各连接一次。测试移动数据时，先在应用里检查**设定 → 移动数据 → 使用移动数据**，再关闭 Wi-Fi。手机连着 Wi-Fi 时，应用会继续使用 Wi-Fi。如果担心流量限额或费用，可改用两个外部 Wi-Fi。运营商或网络条件可能限制移动数据远程游玩。 [PlayStation 移动设备设置](https://www.playstation.com/zh-hans-cn/support/games/playstation-remote-play-on-mobile-devices/)

如果只有一个网络失败，把结果告知该网络管理员或移动运营商。可在手机应用的**设定 → NAT 类型**中查看线索。显示类型 3 或无法读取 NAT 类型时，连接可能受限。如果两个网络都失败，回家后在 PS5 上查看**设定 → 网络 → 连接状态 → 测试互联网连接**，并记下下文列出的信息。如果两个网络都能连接，记录各自的连接条件，便于下次出错时比较。 [PlayStation 连接问题排查](https://www.playstation.com/zh-hans-cn/support/games/ps4-remote-play-connection-troubleshooting/)

## 出现报错时

| 症状 | 优先检查 |
| --- | --- |
| 应用无法登录 | 先查看 PlayStation 服务状态。如有故障，等服务恢复。服务正常时，检查设备是否联网、是否使用 PS5 上的账号，然后重启应用。 |
| 找不到主机或连接超时 | 先检查待机唤醒，再比较两个外部网络。应用显示错误代码时，连同提示文字一起记录。 |
| PS5 显示 `NW-102308-4` | Sony 将其列为主机连接 PlayStation 时发生的通信错误。先查服务状态，能接触主机后记录互联网连接测试结果。 |
| 连上后画面卡顿或中断 | 先看家中网络的上传速度和远程设备的下载速度。Sony 要求每端上传和下载均至少 5 Mbps，建议均达到 15 Mbps。达到该速度后，串流仍可能不稳定。 |

[PlayStation 服务状态](https://status.playstation.com/) · [NW-102308-4 官方说明](https://www.playstation.com/zh-hans-cn/support/error-codes/ps5/nw-102308-4/) · [PlayStation 连接问题排查](https://www.playstation.com/zh-hans-cn/support/games/ps4-remote-play-connection-troubleshooting/)

## 何时停止排查并求助

两个外部网络反复出现同样的错误，或下一步需要改动路由器或安全设置时，停止排查。保留现有防火墙和路由器设置。求助时提供**报错文字和代码、时间、PS5 电源状态、各网络的连接结果，以及已查到的 NAT 类型**。如果 PS5 在家无法通过互联网连接测试，联系家庭宽带运营商。如果只有一个外部网络失败，联系该网络管理员或移动运营商。如果家中互联网正常但两个外部网络仍失败，联系 PlayStation 支持。

下方的**伪代码**与流程图一致，输入是手动记录的连接结果。例如，待机唤醒和外部 Wi-Fi 均成功，只有移动数据失败，预期结果就是联系移动运营商。

```text
if home_rest_mode_connection == failed:
    return check_console_at_home
if outside_a == failed and outside_b == failed:
    return record_results_and_contact_support
if outside_a == failed or outside_b == failed:
    return contact_provider_of_failed_network
return record_working_conditions
```

*2026 年 12 月 19 日对照 Sony PlayStation 官方支持文档核查了菜单和连接条件。未使用 PS5、手机或路由器实测连接或复现错误。*
