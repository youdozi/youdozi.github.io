---
updatedAt: "2026-12-13T09:42:46Z"
description: "제휴 공지에서 무료 지원을 확인했다면, 다음 결정은 어느 저장소에 어떤 권한으로 연결할지입니다."
---

제휴 공지에서 무료 지원을 확인했다면, 다음 결정은 어느 저장소에 어떤 권한으로 연결할지입니다. 저장소 유지보수자는 먼저 보호할 범위를 적고, 프로젝트 운영자는 실제 설치 권한·저장소 선택 범위와 데이터 처리 조건을 확인해야 합니다. 11월 8일 CNCF 프로젝트 스태프 안내에 모든 CNCF 프로젝트를 위한 제공이 다시 명시됐습니다. 이 후속 안내도 도입 전후의 보안 성과를 측정한 자료는 아닙니다. [11월 8일 CNCF 프로젝트 안내](https://contribute.cncf.io/blog/2026/11/08/maintainer-summit-update-from-the-project-staff/)

[날짜판 해당 항목](/ko/digest/2026-04-11/#3-cncf-and-kusari-partner-to-strengthen-software-supply-chain-security-across-cloud-native-projects)

## 저장소 연결 전에 확인할 근거

| 판단 | 받아야 할 자료 |
| --- | --- |
| 연결 승인 | 설치 권한과 저장소 범위, 소스·메타데이터 보관 기간, 연결 해제 후 삭제 정책 |
| 분석 범위 | 같은 릴리스에서 추출한 잠금 파일·SBOM과 도구가 식별한 직접·간접 의존성의 대조 |
| 적용 효과 | 같은 유형의 변경에 대한 도입 전후의 판정 기록. 검토자가 확인한 유효 경고·오탐·누락과 처리 시간을 함께 기록 |

예를 들어 PR 검사에 통과해도 배포 이미지에서만 들어오는 의존성은 분석 목록에 빠질 수 있습니다. 이 경우 이미지 SBOM과 결과를 비교하기 전에는 릴리스 전체를 검토했다고 볼 수 없습니다. 3월 23일 공지에는 특정 PR에 대한 유지보수자 일화가 실렸지만 비교 기간, 전체 변경 건수, 누락을 확인할 기준은 공개되지 않았습니다. 제품을 연결하거나 효과를 실험하지 않았습니다. [3월 23일 CNCF에 게시된 제휴 공지](https://www.cncf.io/blog/2026/03/23/kusari-and-cncf-advancing-software-supply-chain-security-for-cloud-native-projects/)
