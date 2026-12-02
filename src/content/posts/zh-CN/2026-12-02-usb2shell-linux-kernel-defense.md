---
{
  "title": "USB2Shell（CVE-2026-98232）—— Linux 内核在登录前识别 USB 设备时的漏洞",
  "description": "了解 USB 设备识别阶段的风险、Debian 和 Ubuntu 的首个修复版本，以及安装补丁前后如何核对正在运行的 Linux 内核。",
  "language": "zh-CN",
  "translationKey": "2026-12-02-usb2shell-linux-kernel-defense",
  "routeSlug": "2026-12-02-usb2shell-linux-kernel-defense",
  "kind": "post",
  "publishedAt": "2026-12-02T09:55:46+09:00",
  "categories": [
    "security"
  ],
  "tags": [
    "linux",
    "usb",
    "usb2shell",
    "security"
  ],
  "reviewedAt": "2026-12-02",
  "reviewStatus": "source-audited",
  "reviewScope": "已核对官方 CVE 记录、发行版安全公告和 USB 设备策略文档。",
  "reviewSources": [
    "https://www.cve.org/CVERecord?id=CVE-2026-98232",
    "https://cveawg.mitre.org/api/cve/CVE-2026-98232",
    "https://security-tracker.debian.org/tracker/CVE-2026-98232",
    "https://ubuntu.com/security/CVE-2026-98232",
    "https://access.redhat.com/security/cve/cve-2026-98232",
    "https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/security_hardening/protecting-systems-against-intrusive-usb-devices_security-hardening"
  ]
}
---

未修补的 Linux 内核在识别 USB 存储设备时，对设备响应长度的校验不充分，可能造成内存损坏。在某些条件下，该漏洞可能导致代码以管理员权限运行。优先检查自助终端、现场网关和便携设备，尤其是他人能够接触其 USB 端口的设备。 [官方 CVE 记录](https://www.cve.org/CVERecord?id=CVE-2026-98232)

## 锁屏时，内核仍可识别 USB 设备

锁屏保护的是用户会话。自动挂载设置决定是否挂载已识别设备的文件系统。内核识别设备的过程发生得更早，因此，即使没有登录或挂载文件系统，也可能受到漏洞影响。

Linux 项目的 CVE 编号机构（CNA）于 **2026 年 10 月 6 日** 公开了这项 CVE。补丁何时可用取决于发行版版本和软件包。CVSS 3.1 基础评分 **8.4** 来自 Red Hat。设备是否运行受影响的软件包，以及设备是否已遭入侵，需要分别依据证据判断。 [CVE 公开元数据](https://cveawg.mitre.org/api/cve/CVE-2026-98232) · [Red Hat 评估](https://access.redhat.com/security/cve/cve-2026-98232)

## 将运行中的内核与发行版公告对照

![核查流程。读取发行版和正在运行的内核标识，再与公告对照。如需修复，安装补丁并重启，然后核查内核和设备的关键功能。](/assets/img/architecture/usb2shell-kernel-check-zh-CN.svg)

在要检查的 Linux 主机上打开 shell，运行以下只读命令。这些命令无需管理员权限。预期输出为发行版信息（通常包括 `ID` 和 `VERSION_ID`），以及当前运行的内核版本字符串。

```sh
cat /etc/os-release
uname -r
```

先确定正在运行的内核来自供应商的哪个软件包，再查看对应发行版版本和软件包分支的公告。发行版会将修复回移到现有内核分支，因此只比较内核版本号无法判断某个构建是否受影响。下表列出的是**首个修复版本**。例如，核查时 Debian 13 安全仓库的表格列出了较新的 `6.12.118-1`，而首个修复版本是 `6.12.113-1`。 [Debian 安全追踪器](https://security-tracker.debian.org/tracker/CVE-2026-98232) · [Ubuntu 安全公告](https://ubuntu.com/security/CVE-2026-98232)

| 发行版 | 源码包 | 首个修复版本或状态 |
| --- | --- | --- |
| Debian 12 | `linux` | 不受影响。默认软件包不含有漏洞的代码。 |
| Debian 12 | `linux-6.12` | `6.12.113-1~deb12u1` |
| Debian 13 | `linux` | `6.12.113-1` |
| Ubuntu 22.04 LTS | `linux-hwe-6.8` | `6.8.0-149.149~22.04.1` |

## 安装补丁后检查设备

在受影响的设备上安装供应商支持的内核补丁，并在维护窗口内重启。重启后再次运行相同命令，确认运行中的内核与已修复软件包的构建一致。然后检查设备的关键功能和必需的外设是否正常工作。

如果补丁暂时无法安装，请限制对外露 USB 端口的物理访问。也可采用 USB 设备准入策略，前提是组织已用所需外设验证相关功能。这些措施能暂时减少暴露。 [Red Hat USB 设备防护指南](https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/security_hardening/protecting-systems-against-intrusive-usb-devices_security-hardening)
