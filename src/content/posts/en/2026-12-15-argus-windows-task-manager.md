---
kind: post
publishedAt: "2026-12-15T00:08:48+09:00"
language: en
translationKey: 2026-12-15-argus-windows-task-manager
routeSlug: 2026-12-15-argus-windows-task-manager
title: "Why Did My PC Slow Down Yesterday? A Look at Argus, a Windows Task Manager Built in Rust"
description: "Use Argus History to investigate a Windows slowdown during a Gradle build, and see what its five-second aggregation, retention limits, and MCP access cover."
categories: [dev, rust]
tags: [argus, windows, monitoring, gradle, mcp]
reviewedAt: "2026-12-15"
reviewStatus: source-audited
reviewScope: "Checked Argus v0.8.0 platform support and features, History retention, MCP access, and the conditions of the project benchmarks against official sources. The Gradle scenario is fictional. No Windows runtime testing or independent performance measurements were performed."
reviewSources:
  - https://github.com/Ray-lea/Argus/blob/v0.8.0/readme/README.ko.md
  - https://github.com/Ray-lea/Argus/blob/v0.8.0/LICENSE
  - https://github.com/Ray-lea/Argus/releases/tag/v0.8.0
  - https://github.com/Ray-lea/Argus/blob/v0.8.0/docs/architecture/core/history.md
  - https://github.com/Ray-lea/Argus/blob/edf5b0a80a593af8440a9bc61c71d0ab7562ebc9/docs-en/guide/history.md
  - https://github.com/Ray-lea/Argus/blob/edf5b0a80a593af8440a9bc61c71d0ab7562ebc9/docs-en/architecture/core/history.md
  - https://github.com/Ray-lea/Argus/blob/edf5b0a80a593af8440a9bc61c71d0ab7562ebc9/docs-en/guide/settings/ai-access.md
  - https://github.com/Ray-lea/Argus/blob/edf5b0a80a593af8440a9bc61c71d0ab7562ebc9/docs/start/comparison.md
  - https://github.com/Ray-lea/Argus/blob/edf5b0a80a593af8440a9bc61c71d0ab7562ebc9/website/src/data/README.md
  - https://docs.oracle.com/en/java/javase/25/docs/specs/man/jcmd.html
---

A development PC suddenly slows down during a Gradle build in IntelliJ. Docker Desktop and Chrome are open too. By the time Windows Task Manager opens, CPU usage is back to normal. **If Argus was recording during the slowdown, you can find the system load and busiest processes in History and match them against the build log.**

Argus is an open-source task manager written in Rust. It reads system information through native Windows APIs and draws its interface with GPUI Kit. It supports x64 and ARM64 on Windows 10 22H2 (build 19045) or later and on Windows 11. It requires DirectX 11-capable graphics hardware and drivers, and Korean is available as an interface language. The license is AGPL-3.0-or-later. As of December 15, 2026, the latest stable release was v0.8.0, published on December 7. This article draws on official project sources. It involved no Windows runtime testing or independent performance measurements. [Official Korean README and Processes screenshot](https://github.com/Ray-lea/Argus/blob/v0.8.0/readme/README.ko.md) · [License](https://github.com/Ray-lea/Argus/blob/v0.8.0/LICENSE) · [v0.8.0 release](https://github.com/Ray-lea/Argus/releases/tag/v0.8.0)

## How Argus compares with Windows Task Manager

Both tools show live CPU, memory, disk, network, and GPU activity and can end processes or process trees. The built-in Task Manager is enough for a quick look at what's running, with no installation required. Argus is useful when you need to revisit a spike from days ago or look up the processes holding ports and files in the same app.

| What to check | Windows Task Manager | Argus |
| --- | --- | --- |
| Past load and busiest processes | Performance charts show the last 60 seconds | Look up past moments and busy processes if recording was enabled |
| CPU temperature and power, disk SMART | Use a separate tool for CPU temperature and SMART | Shows readings where hardware and permissions allow |
| Ports and file locks | Use Resource Monitor or another tool | Search ports in Connections or drag in a file or folder |
| Handle or process leaks | Watch counts and the process list yourself | Flags suspected handle growth or lingering processes |

In v0.8.0, recording new CPU temperature readings requires kernel sensors to be enabled on a supported x64 system. Readings unavailable from the device or under the current permissions are left blank in history. [Official feature comparison](https://github.com/Ray-lea/Argus/blob/edf5b0a80a593af8440a9bc61c71d0ab7562ebc9/docs/start/comparison.md) · [v0.8.0 sensor changes](https://github.com/Ray-lea/Argus/releases/tag/v0.8.0)

## Trace a slowdown during a Gradle build

Narrow the time range in History and select a spike on the CPU chart. The process table below shows usage at that point. Check the memory, disk, network, and GPU charts over the same period. The Argus project provides official screenshots of both Processes and History. [Official Processes screenshot](https://github.com/Ray-lea/Argus/blob/v0.8.0/docs/images/screenshot-en-light.png) · [Official History screenshot and chart guide](https://github.com/Ray-lea/Argus/blob/edf5b0a80a593af8440a9bc61c71d0ab7562ebc9/docs-en/guide/history.md#charts)

The following ten-minute Gradle build scenario uses fictional data. CPU and memory in use are **system-wide readings**. The last column names a process worth inspecting at each point.

| Time | System CPU | System memory | Process to inspect |
| --- | ---: | ---: | --- |
| 14:00 | 18% | 12 GB | `idea64.exe` |
| 14:02 | 94% | 18 GB | `java.exe` |
| 14:05 | 87% | 22 GB | `vmmemWSL` |
| 14:08 | 45% | 24 GB | `chrome.exe` |
| 14:10 | 15% | 16 GB | `idea64.exe` |

The 94% reading at 14:02 is for the entire PC. Check the CPU usage and PID of `java.exe`, then line up timestamps and time zones with the Gradle task and JVM logs to see how much of the activity came from the build. If `vmmemWSL` was busy at 14:05, check WSL and Docker container activity. The memory increase around 14:08 is a reason to inspect JVM heap and browser tab usage separately. A matching process name and timestamp give you a lead. Confirming the cause takes more evidence.

## Check ports, file locks, and suspected leaks

- **Port 8080.** If Spring Boot fails to start because the port is in use, search for `8080` in Argus Connections. Find the listening row with local port 8080 and read its PID to see whether an earlier development server is still running.
- **File locks.** If Gradle `clean` fails to delete a directory, drag the file or folder into Argus. If Argus lists a process, check whether the IDE, a Gradle daemon, or another program opened the file.
- **Handle and process leaks.** If repeated runs leave the handle count climbing or child processes behind, find the flagged process and time in Argus. For a JVM, use the JDK's `jcmd <PID> GC.heap_info` and `jcmd <PID> Thread.print` under the same Windows account to inspect its heap and threads. Replace `<PID>` with the actual PID of the target JVM.

[Argus usage guide](https://github.com/Ray-lea/Argus/blob/v0.8.0/readme/README.ko.md#features) · [JDK jcmd reference](https://docs.oracle.com/en/java/javase/25/docs/specs/man/jcmd.html)

In Windows PowerShell, you can also look up the PID listening on local TCP port 8080. Expect the process name and PID when there is a listener, or no rows when there is none.

```powershell
$listeners = Get-NetTCPConnection -LocalPort 8080 -State Listen -ErrorAction SilentlyContinue
$listeners | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object {
    Get-Process -Id $_
}
```

## How History retains data

While Argus runs with recording enabled, it keeps individual samples from the last ten minutes in memory. It normally aggregates five seconds of readings into one frame on disk. Each frame contains system readings and roughly 20 of the busiest processes across different metrics by default. If the background refresh interval is set above five seconds, recording follows that interval. [History guide](https://github.com/Ray-lea/Argus/blob/edf5b0a80a593af8440a9bc61c71d0ab7562ebc9/docs-en/guide/history.md)

![Argus keeps ten minutes of samples in memory and normally writes a frame every five seconds to files grouped by UTC day. Maintenance prunes old days and then merges remaining days older than seven days into minute frames.](/assets/img/architecture/argus-history-en.svg)

This pseudocode shows the default flow with recording enabled. It omits sampling interval exceptions and file format details. The default retention limits are 30 days and 2 GiB. Maintenance first removes the oldest days to enforce the limits, then merges remaining daily files older than seven days into minute buckets. [History architecture](https://github.com/Ray-lea/Argus/blob/edf5b0a80a593af8440a9bc61c71d0ab7562ebc9/docs-en/architecture/core/history.md) · [v0.8.0 retention architecture](https://github.com/Ray-lea/Argus/blob/v0.8.0/docs/architecture/core/history.md)

```text
on_sample(sample):
    recent.keep_for(10 minutes, sample)
    window.add(sample)
    if window.is_ready(5 seconds):
        frame = aggregate(window, top_processes ≈ 20)
        append_to_utc_day(frame)
        window.clear()

maintain_history():
    prune_oldest_days(max_age=30 days, max_size=2 GiB)
    merge_remaining_days_older_than(7 days, bucket=1 minute)
```

A full day of uninterrupted recording produces `24 × 60 × 60 ÷ 5 = 17,280` frames. Merging to one-minute buckets leaves `24 × 60 = 1,440` frames, about 91.7% fewer. The storage savings depend on what each frame contains. Minute frames retain values such as averages and maxima, but reconstructing exactly when activity began within a minute is difficult. A short spike can disappear into the average. History also offers little evidence about processes outside the top list or periods when Argus was not recording. [Aggregation and gaps in History](https://github.com/Ray-lea/Argus/blob/edf5b0a80a593af8440a9bc61c71d0ab7562ebc9/docs-en/architecture/core/history.md)

## What MCP can read

AI access arrived in v0.8.0 and is off by default. When enabled, a local AI client running under the same Windows user can query processes, performance, history, services, and startup items through read-only MCP tools. You could ask which periods between 2 p.m. and 3 p.m. yesterday had high CPU usage and which processes were busiest. Check ports or network connections in the Argus interface. MCP excludes command lines, window titles, account names, IP and MAC addresses, open handles, and file locks. App names and paths can reveal installed software or what you are working on even when parts of a path are masked. Check what the client sends before enabling access because it may forward results to an external model provider. [Official AI access guide](https://github.com/Ray-lea/Argus/blob/edf5b0a80a593af8440a9bc61c71d0ab7562ebc9/docs-en/guide/settings/ai-access.md)

## Response times measured by the project

The table shows median interaction times published by the Argus project. Both physical PCs ran Windows 11 26H2 and Argus 0.8.0+1736. Both tools ran as administrator in 1240×800 DIP windows. The idle system was a Ryzen 9 9950X desktop at about 12% overall CPU usage. The busy system was a Core i5-13500HX laptop at about 76%.

| Action | Argus, idle | Task Manager, idle | Argus, busy | Task Manager, busy |
| --- | ---: | ---: | ---: | ---: |
| Processes → CPU performance | 30 ms | 204 ms | 70 ms | 604 ms |
| Sort by PID | 52 ms | 871 ms | 73 ms | 2,550 ms |
| Cold start | 739 ms | 2,970 ms | 1,015 ms | 6,215 ms |

The project used screen capture to time the first frame that fully showed the target view after a click or launch. It measured page switches and launches six times each, and sorting twelve times. For a cold start, the project ended all processes for the app and kept the system file cache. These results do not establish response times on other PCs or the overhead of recording in the background. [Official comparison results](https://github.com/Ray-lea/Argus/blob/edf5b0a80a593af8440a9bc61c71d0ab7562ebc9/docs/start/comparison.md) · [Method and raw data](https://github.com/Ray-lea/Argus/blob/edf5b0a80a593af8440a9bc61c71d0ab7562ebc9/website/src/data/README.md)

## Install Argus and compare readings around a build

1. Choose the x64 or ARM64 installer for your PC from the release page. A portable executable is also available. [Official download](https://github.com/Ray-lea/Argus/releases/tag/v0.8.0)
2. Switch the interface language to Korean and check that recording is enabled and that the retention limits suit your needs.
3. Note the start time and run your usual Gradle build. Keep the finish time and the Gradle log.
4. Compare system CPU, memory, and disk activity in History before, during, and after the build. Open the per-process readings during the spike and match the timestamps against the Gradle tasks in the log.
