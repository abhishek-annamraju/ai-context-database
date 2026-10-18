# OPC UA endpoints (read-only)

| Rig | Endpoint | Security | Last heartbeat |
|---|---|---|---|
| R-01 Ridgeline 1 | opc.tcp://r-01-edge.ridgeline.local:4840 | Basic256Sha256, sign & encrypt | 2024-09-30 23:59 |
| R-02 Ridgeline 2 | opc.tcp://r-02-edge.ridgeline.local:4840 | Basic256Sha256, sign & encrypt | 2024-09-30 23:58 |
| R-03 Nordic Star | opc.tcp://r-03-edge.ridgeline.local:4840 | Basic256Sha256, sign & encrypt | 2024-09-30 23:57 |
| R-04 Prairie Hawk | opc.tcp://r-04-edge.ridgeline.local:4840 | Basic256Sha256, sign & encrypt | 2024-09-30 23:56 |
| R-05 Prairie Falcon | opc.tcp://r-05-edge.ridgeline.local:4840 | Basic256Sha256, sign & encrypt | 2024-09-30 23:55 |
| R-06 Pampa 1 | opc.tcp://r-06-edge.ridgeline.local:4840 | Basic256Sha256, sign & encrypt | 2024-09-30 23:54 |
| R-07 Pampa 2 | opc.tcp://r-07-edge.ridgeline.local:4840 | Basic256Sha256, sign & encrypt | 2024-09-30 23:53 |
| R-08 Ridgeline 8 | opc.tcp://r-08-edge.ridgeline.local:4840 | Basic256Sha256, sign & encrypt | 2024-09-30 23:52 |
| R-09 Desert Fox | opc.tcp://r-09-edge.ridgeline.local:4840 | Basic256Sha256, sign & encrypt | 2024-09-30 23:51 |
| R-10 Lone Star | opc.tcp://r-10-edge.ridgeline.local:4840 | Basic256Sha256, sign & encrypt | 2024-09-30 23:50 |
| R-11 Nordic Wind | opc.tcp://r-11-edge.ridgeline.local:4840 | Basic256Sha256, sign & encrypt | 2024-09-30 23:49 |
| R-12 Pampa 3 | opc.tcp://r-12-edge.ridgeline.local:4840 | Basic256Sha256, sign & encrypt | 2024-09-30 23:48 |

The PI connector polls every second and forwards to PI Data Archive `RTOC-PI01`. R-07's torque tag has reported bad quality since the top-drive swap on 14 Sep; RTOC has a ticket open (INC-4471).
