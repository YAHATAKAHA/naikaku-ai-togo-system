import type { TeamLocale } from "./domain/localTeam";

const ja = {
  title: "AI 内閣に仕事を任せる", project: "作業フォルダ", choose: "フォルダを選択", projectPlaceholder: "/Users/…/project",
  mission: "依頼内容", missionPlaceholder: "例：ログインの不具合を修正し、テストで確認する",
  team: "内閣の編成", planner: "計画", executor: "実行", reviewer: "審査", verification: "テスト・検証",
  rounds: "最大修正回数", start: "内閣で実行", stop: "停止", resume: "続行", newTask: "新しい依頼",
  single: "単独 CLI", preview: "計画だけ試す", providers: "API 接続", advanced: "従来の詳細設定",
  history: "履歴", current: "実行状況", noHistory: "まだ実行履歴はありません", noRun: "実行待ち",
  refresh: "接続を更新", connection: "ローカル Gateway に接続できません。", retry: "再接続",
  plan: "計画書", review: "審査結果", changes: "変更ファイル", checks: "検証コマンド",
  evidence: "証跡フォルダ", step: "工程", session: "セッション", invocation: "呼び出し ID", round: "ラウンド",
  queued: "待機中", running: "実行中", passed: "合格", "needs-review": "要確認", failed: "失敗", stopped: "停止", interrupted: "中断", completed: "完了",
  revise: "修正", block: "停止", ready: "利用可能", unavailable: "未設定", loading: "確認中",
  localModel: "ローカルモデル", model: "モデル", notInstalled: "未導入", loginRequired: "ログインが必要", modelRequired: "モデルが必要",
  configured: "本機の認証", subscription: "既存のサブスクリプション", unverified: "認証未確認",
  scope: "選んだフォルダで実行。計画・審査は読み取り専用です。CLI や API がリモートモデルを利用する場合があります。",
  missing: "作業フォルダと依頼内容を入力してください。", needsBackend: "利用できる AI を各役割に設定してください。",
  noEvidence: "まだ証跡はありません", showLog: "出力", noChange: "変更なし", busy: "準備中…"
};

type TeamCopy = typeof ja;

const en: TeamCopy = {
  title: "Give the AI cabinet a task", project: "Project folder", choose: "Choose folder", projectPlaceholder: "/Users/…/project",
  mission: "Task", missionPlaceholder: "Example: Fix the login bug and verify it with tests",
  team: "Cabinet roles", planner: "Plan", executor: "Implement", reviewer: "Review", verification: "Run checks",
  rounds: "Maximum revision rounds", start: "Start cabinet", stop: "Stop", resume: "Continue", newTask: "New task",
  single: "Single CLI", preview: "Preview plan only", providers: "API connections", advanced: "Advanced workbench",
  history: "History", current: "Run status", noHistory: "No previous runs", noRun: "Ready to start",
  refresh: "Refresh connections", connection: "Cannot connect to the local gateway.", retry: "Reconnect",
  plan: "Plan", review: "Review", changes: "Changed files", checks: "Verification commands",
  evidence: "Evidence folder", step: "Step", session: "Session", invocation: "Invocation ID", round: "Round",
  queued: "Queued", running: "Running", passed: "Passed", "needs-review": "Needs review", failed: "Failed", stopped: "Stopped", interrupted: "Interrupted", completed: "Completed",
  revise: "Revise", block: "Block", ready: "Ready", unavailable: "Unavailable", loading: "Checking",
  localModel: "Local model", model: "Model", notInstalled: "Not installed", loginRequired: "Sign in required", modelRequired: "Model required",
  configured: "Local authentication", subscription: "Existing subscription", unverified: "Login unverified",
  scope: "Runs in the selected folder. Planning and review are read-only. Some CLIs and APIs use remote models.",
  missing: "Select a project and enter a task.", needsBackend: "Choose an available backend for every role.",
  noEvidence: "No evidence yet", showLog: "Output", noChange: "No changes", busy: "Preparing…"
};

const zhHans: TeamCopy = {
  title: "把任务交给 AI 内阁", project: "项目文件夹", choose: "选择文件夹", projectPlaceholder: "/Users/…/project",
  mission: "任务", missionPlaceholder: "例如：修复登录故障，并用测试验证",
  team: "内阁分工", planner: "规划", executor: "执行", reviewer: "审查", verification: "测试验证",
  rounds: "最大修改轮数", start: "开始协作", stop: "停止", resume: "继续", newTask: "新任务",
  single: "单独 CLI", preview: "只预览计划", providers: "API 连接", advanced: "旧版详细工作台",
  history: "历史任务", current: "工作进度", noHistory: "暂无历史任务", noRun: "等待开始",
  refresh: "刷新连接", connection: "无法连接本地网关。", retry: "重新连接",
  plan: "规划报告", review: "审查结论", changes: "修改文件", checks: "验证命令",
  evidence: "证据目录", step: "步骤", session: "会话", invocation: "调用 ID", round: "轮次",
  queued: "等待中", running: "进行中", passed: "通过", "needs-review": "需要确认", failed: "失败", stopped: "已停止", interrupted: "已中断", completed: "完成",
  revise: "退修", block: "阻止", ready: "可用", unavailable: "不可用", loading: "检测中",
  localModel: "本地模型", model: "模型", notInstalled: "未安装", loginRequired: "需要登录", modelRequired: "需要模型",
  configured: "本机认证", subscription: "已有订阅", unverified: "登录未验证",
  scope: "在所选文件夹工作；规划、审查为只读。部分 CLI 和 API 会使用远程模型。",
  missing: "请选择项目文件夹并填写任务。", needsBackend: "请为每个角色选择可用的 AI。",
  noEvidence: "暂无证据", showLog: "输出", noChange: "没有修改", busy: "准备中…"
};

const zhHant: TeamCopy = {
  title: "將任務交給 AI 內閣", project: "專案資料夾", choose: "選擇資料夾", projectPlaceholder: "/Users/…/project",
  mission: "任務", missionPlaceholder: "例如：修正登入問題，並以測試驗證",
  team: "內閣分工", planner: "規劃", executor: "執行", reviewer: "審查", verification: "測試驗證",
  rounds: "最大修正輪數", start: "開始協作", stop: "停止", resume: "繼續", newTask: "新任務",
  single: "單獨 CLI", preview: "只預覽計畫", providers: "API 連線", advanced: "舊版詳細工作台",
  history: "歷史任務", current: "工作進度", noHistory: "尚無歷史任務", noRun: "等待開始",
  refresh: "重新整理連線", connection: "無法連線至本機閘道。", retry: "重新連線",
  plan: "規劃報告", review: "審查結論", changes: "修改檔案", checks: "驗證指令",
  evidence: "證據資料夾", step: "步驟", session: "工作階段", invocation: "呼叫 ID", round: "輪次",
  queued: "等待中", running: "進行中", passed: "通過", "needs-review": "需要確認", failed: "失敗", stopped: "已停止", interrupted: "已中斷", completed: "完成",
  revise: "退修", block: "阻止", ready: "可用", unavailable: "不可用", loading: "偵測中",
  localModel: "本機模型", model: "模型", notInstalled: "未安裝", loginRequired: "需要登入", modelRequired: "需要模型",
  configured: "本機認證", subscription: "現有訂閱", unverified: "登入未驗證",
  scope: "在選定資料夾執行；規劃與審查唯讀。部分 CLI 和 API 會使用遠端模型。",
  missing: "請選擇專案資料夾並填寫任務。", needsBackend: "請為每個角色選擇可用的 AI。",
  noEvidence: "尚無證據", showLog: "輸出", noChange: "沒有修改", busy: "準備中…"
};

const ko: TeamCopy = {
  title: "AI 내각에 작업 맡기기", project: "프로젝트 폴더", choose: "폴더 선택", projectPlaceholder: "/Users/…/project",
  mission: "작업", missionPlaceholder: "예: 로그인 오류를 수정하고 테스트로 확인",
  team: "내각 구성", planner: "계획", executor: "실행", reviewer: "검토", verification: "테스트 검증",
  rounds: "최대 수정 횟수", start: "협업 시작", stop: "중지", resume: "계속", newTask: "새 작업",
  single: "단일 CLI", preview: "계획 미리 보기", providers: "API 연결", advanced: "기존 상세 작업대",
  history: "작업 기록", current: "진행 상황", noHistory: "실행 기록 없음", noRun: "시작 대기",
  refresh: "연결 새로 고침", connection: "로컬 게이트웨이에 연결할 수 없습니다.", retry: "다시 연결",
  plan: "계획서", review: "검토 결과", changes: "변경 파일", checks: "검증 명령",
  evidence: "증거 폴더", step: "단계", session: "세션", invocation: "호출 ID", round: "라운드",
  queued: "대기 중", running: "진행 중", passed: "통과", "needs-review": "검토 필요", failed: "실패", stopped: "중지됨", interrupted: "중단됨", completed: "완료",
  revise: "수정", block: "차단", ready: "사용 가능", unavailable: "사용 불가", loading: "확인 중",
  localModel: "로컬 모델", model: "모델", notInstalled: "미설치", loginRequired: "로그인 필요", modelRequired: "모델 필요",
  configured: "로컬 인증", subscription: "기존 구독", unverified: "로그인 미확인",
  scope: "선택한 폴더에서 실행하며 계획과 검토는 읽기 전용입니다. 일부 CLI와 API는 원격 모델을 사용합니다.",
  missing: "프로젝트 폴더를 선택하고 작업을 입력하세요.", needsBackend: "각 역할에 사용 가능한 AI를 선택하세요.",
  noEvidence: "아직 증거 없음", showLog: "출력", noChange: "변경 없음", busy: "준비 중…"
};

export const localTeamCopy: Record<TeamLocale, TeamCopy> = { ja, en, "zh-Hans": zhHans, "zh-Hant": zhHant, ko };
