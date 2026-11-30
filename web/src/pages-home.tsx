import { useState } from 'react';
import { SPECIES } from '@shared/species';
import { APP_NAME, RELEASES_URL, REPO_URL } from './brand';
import { ChristmasScene } from './components/ChristmasScene';
import { go } from './lib/router';
import { useLatestRelease } from './lib/release';

/** 메인 겸 안내 페이지: 소개 → 설치 → 시작 → 자주 묻는 것 */
export function Home() {
  const rel = useLatestRelease();
  const [name, setName] = useState('');
  const dl = (href: string | null | undefined, label: string) => (
    <a className="btn primary" href={href ?? RELEASES_URL}>
      {label}
    </a>
  );
  return (
    <>
      <div className="scene-wrap">
        <ChristmasScene />
        <div className="scene-title">
          <h1>{APP_NAME}</h1>
          <p>화면 구석의 나만의 펫</p>
        </div>
      </div>

      <section className="block">
        <h2>뭐 하는 앱이냐면</h2>
        <div className="features">
          <div className="feature">
            <strong>펫</strong>
            <p>작업 중인 창 위를 어슬렁거리다가 벽을 타고, 마우스 커서에 매달리기도 해요. 쓰다듬고 밥을 주면 자라고, 뽑기로 동물 {SPECIES.length}종을 모아요.</p>
          </div>
          <div className="feature">
            <strong>내 웹 화면 검사</strong>
            <p>
              localhost 로 띄운 화면을 펫이 훑어봐요. alt 없는 이미지, 이름 없는 버튼, 대비가 낮은 글자처럼 AI 로 화면을 만들 때 자주 빠지는 기본기 50가지를 찾아서, 어디가 왜 문제인지와 고치는 법을 말풍선으로 알려 줘요.
            </p>
          </div>
          <div className="feature">
            <strong>친구와 꾸미기</strong>
            <p>GitHub 아이디로 친구를 맺으면 서로의 펫을 데리고 다닐 수 있어요. 모자·목도리·소품을 입히고, 경매장에서 사고팔 수도 있어요.</p>
          </div>
        </div>
      </section>

      <section className="block" id="install">
        <h2>설치</h2>
        <div className="install">
          <div className="install-card">
            <h3>Windows</h3>
            <p className="muted">Windows 10/11, 64비트. 관리자 권한도 Node.js 도 필요 없어요.</p>
            {dl(rel?.windows, rel ? `설치 파일 받기 (v${rel.version})` : '설치 파일 받기')}
            <ol>
              <li>받은 <code>Setup-….exe</code> 를 실행해요.</li>
              <li>"Windows의 PC 보호" 창이 뜨면 <b>추가 정보</b> 를 누르고 <b>실행</b> 을 눌러요. 서명하지 않은 앱이라 나오는 경고예요.</li>
              <li>설치가 끝나면 펫이 바로 나타나요.</li>
            </ol>
          </div>
          <div className="install-card">
            <h3>
              macOS <span className="tag">시험판</span>
            </h3>
            <p className="muted">Apple Silicon 과 Intel 둘 다 있어요. 직접 써 본 사람이 아직 적어서 시험판이에요.</p>
            <div className="btn-row">
              {dl(rel?.macArm, 'Apple Silicon')}
              {dl(rel?.macIntel, 'Intel')}
            </div>
            <ol>
              <li>zip 을 풀어서 앱을 <b>응용 프로그램</b> 폴더에 넣어요.</li>
              <li>처음 열 때 막히면 앱을 우클릭해서 <b>열기</b> 를 누르거나, <b>시스템 설정 → 개인정보 보호 및 보안</b> 에서 <b>그래도 열기</b> 를 눌러요.</li>
            </ol>
          </div>
        </div>
        <p className="muted">한 번 설치하면 새 버전은 앱이 알아서 받아 둬요. 로그인하지 않아도 대부분 그대로 쓸 수 있어요.</p>
      </section>

      <section className="block">
        <h2>써 보려면</h2>
        <ol className="steps">
          <li>펫을 <b>우클릭</b> 하면 메뉴가 열려요. 쓰다듬기·밥·설정·친구·경매장이 다 여기 있어요.</li>
          <li>화면 검사는 메뉴의 <b>검사 도구 → 검사 체험</b> 부터 해 보면 쉬워요. 내 프로젝트는 localhost 주소를 열어 두면 돼요.</li>
          <li>뽑기·친구·랭킹을 쓰려면 <b>온라인 탭 → GitHub 로그인</b>. 로그인하면 다른 PC 에서도 같은 펫을 이어서 키워요.</li>
          <li>모은 동물과 친구는 이 사이트의 <b>내 컬렉션 · 친구 · 랭킹</b> 에서 볼 수 있어요.</li>
        </ol>
        <form
          className="search"
          onSubmit={(e) => {
            e.preventDefault();
            const n = name.trim().replace(/^@/, '');
            if (n) go(`/u/${encodeURIComponent(n)}`);
          }}
        >
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="GitHub 이름으로 다른 사람 펫 보기" maxLength={39} aria-label="GitHub 이름" />
          <button className="btn" type="submit">보기</button>
        </form>
      </section>

      <section className="block">
        <h2>자주 묻는 것</h2>
        <details>
          <summary>로그인하면 내 정보가 어디까지 저장돼요?</summary>
          <p>
            GitHub 이름, 아바타 주소, 펫 기록(동물·경험치·뽑기권·꾸미기)이 서버에 저장돼요. 이메일은 저장하지 않고, 검사한 페이지 내용도 서버로 보내지 않아요. 로그인하지 않으면 모든 기록이 내 PC 안에만 있어요.
            자세한 내용은 <a href={`${REPO_URL}#개인정보와-안전`} target="_blank" rel="noreferrer">README</a> 에 있어요.
          </p>
        </details>
        <details>
          <summary>오류 정보는 보내나요?</summary>
          <p>기본은 꺼져 있어요. 설정에서 직접 켠 경우에만 "어떤 오류가 몇 번 났는지"만 익명으로 보내요.</p>
        </details>
        <details>
          <summary>펫이 안 보여요</summary>
          <p>작업 표시줄 오른쪽 아래 트레이 아이콘을 눌러 메뉴를 열어 보세요. 펫이 화면 밖으로 나간 거라면 메뉴에서 자리를 되돌릴 수 있어요.</p>
        </details>
        <p className="muted">
          <a href={REPO_URL} target="_blank" rel="noreferrer">GitHub 저장소</a> · <a href={`${REPO_URL}/issues`} target="_blank" rel="noreferrer">문제 알리기</a>
        </p>
      </section>
    </>
  );
}
