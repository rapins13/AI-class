# AI 기반 세포유전자치료 · 2026년 2학기

## 실제 사이트에 마지막 주 조원 상호평가 켜기

학생은 **기존처럼 학번만 입력**해 로그인하며, 마지막 주에는 본인을 제외한 같은 조원 세 명을 **이름으로** 평가합니다. 실제 평가 데이터는 기존 Firebase Firestore에 저장됩니다.

교수자 설정을 한 번 저장해야 실제 학생들이 평가할 수 있습니다.

1. 교수자 전용 [조 편성 JSON](2026_AI수업_최종조편성_교수자전용.json) 파일을 채팅에서 내려받아 PC에 보관합니다. 해당 파일에는 5개 조, 학생 20명의 학번·조·이름이 들어 있습니다. **공개 GitHub에는 올리지 마세요.**
2. 데모가 아닌 **실제 사이트** `https://rapins13.github.io/AI-class/2026/index.html`에 접속해 **교수자 로그인**합니다.
3. **수업 설정 → 실제 상호평가 활성화 · 최종 조 편성 불러오기**에서 JSON 파일을 선택합니다. 명단과 조 이름을 채우고 **마지막 수업의 상호평가를 활성화 / 제출 가능** 상태로 준비합니다. 마지막 수업이 없으면 2026-12-17 수업을 만듭니다.
4. 가장 아래 **설정 저장**을 누르고, 교수자 **조원 상호평가** 탭에 진입해 준비 상태를 확인합니다.
5. 일반 학생 사이트에 학번으로 로그인하면 마지막 수업에서 자기 자신을 제외한 같은 조원 세 명의 **이름**과 5개 평가 항목이 표시됩니다.

**기존 수업 일정 및 기록 보호:** 업로드한 명단과 기존 제출 기록이 충돌하면 저장이 거부됩니다. 새로운 명단 입력으로 과거 제출 기록을 삭제하지 않습니다.

### 평가 항목 및 결과

참여도 / 실질적 기여도 / 책임감 / 협업 및 소통 / 문제 해결 및 창의성을 각각 1~5점으로 평가합니다. **기타 의견**은 선택사항입니다. 교수자 화면에서 학생별 25점 만점 평균, 제출 현황, 상세 기록, CSV 다운로드를 제공합니다.

### 보안 참고

사용자 요청에 따라 **학번만 입력하는 기존 로그인 방식**을 유지했습니다. 학번은 본인 인증 수단이 아니므로, 학번을 아는 타인이 대리 제출할 가능성과 Firebase Security Rules에 따른 접근 통제 문제는 남아 있습니다. 학생에게 타인의 학번을 사용하지 않도록 안내하고 평가자·평가 대상의 개인정보 취급에 주의하세요.

실제 Firebase 설정을 자동으로 변경하는 코드가 아니라, **교수자 로그인 후 설정 저장을 통해 활성화하는 구조**입니다. `?demo=1`은 가상 학생 명단만 이용합니다.

## 상호평가 제출 시 `Missing or insufficient permissions` 오류

이 오류(`permission-denied`)는 사이트 화면 문제가 아니라 **Firestore Security Rules가 제출 문서의 쓰기를 거부**했을 때 나타납니다. 기존 저장 로직은 트랜잭션으로 `classroom_free/2026-2/records/{수업일}_{학번}` 경로에 `peerRatings` 필드를 포함하여 저장합니다. 기존 규칙이 해당 필드를 허용하지 않거나, 익명 학생의 쓰기 권한을 허용하지 않으면 제출에 실패합니다.

**Firebase 콘솔 → 프로젝트 `ai-gene-cell-therapy` → Firestore Database → Rules**에서 현재 전체 규칙을 먼저 백업하고, *기존 다른 규칙을 지우지 말고* `match /databases/{database}/documents` 내부에 다음 조건부 블록을 추가할 수 있습니다.

```firestore
// 2026-2학기 조원 상호평가 제출에 한정한 예시.
// 별도의 신원 확인은 하지 않으므로 학번만 알면 타인 명의 제출 가능.
match /classroom_free/{semester}/records/{recordId} {
  allow create, update: if semester == '2026-2'
    && request.resource.data.keys().hasOnly([
      'session', 'studentId', 'group', 'questions',
      'ratings', 'peerRatings', 'version', 'updatedAt'
    ])
    && request.resource.data.keys().hasAll([
      'session', 'studentId', 'group', 'questions',
      'ratings', 'peerRatings', 'version', 'updatedAt'
    ])
    && request.resource.data.session is string
    && request.resource.data.studentId is string
    && request.resource.data.group is string
    && request.resource.data.questions is int
    && request.resource.data.version is int
    && request.resource.data.ratings is map
    && request.resource.data.peerRatings is map
    && request.resource.data.peerRatings.size() == 3
    && recordId == request.resource.data.session + '_' + request.resource.data.studentId;
}
```

새 규칙을 **게시(Publish)** 하고 실제 학생 학번으로 1명 테스트한 다음, 교수자 '조원 상호평가' 탭에 해당 제출이 반영되는지 확인하세요. 기존 규칙과 중복된 `allow` 조건은 **OR 관계**이므로 추가 블록은 접근권한을 확대합니다. 이 예시는 학생 본인 인증을 강제하지 않으며, 백엔드 명단을 이용한 대리 제출 방지 기능도 아닙니다. 평가 마감 후 해당 임시 규칙은 제거하는 것이 좋습니다.

앱 화면의 오류 메시지는 기록을 잃지 않도록 수정했습니다. `permission-denied`가 뜨면 제출은 실패한 상태입니다. **서버 규칙을 수정하지 않고 GitHub 코드만 변경해서는 이 문제를 해결할 수 없습니다.**
