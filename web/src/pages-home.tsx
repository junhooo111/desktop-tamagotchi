import { useState } from 'react';
import { APP_NAME, RELEASES_URL, REPO_URL } from './brand';
import { ChristmasScene } from './components/ChristmasScene';
import { go } from './lib/router';
import { useLatestRelease } from './lib/release';

/** 메인이자 가이드: 소개 → 설치 → 시작하기 → 자주 묻는 것 */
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
          <p>내 화면 구석에 사는 도트 펫</p>
        </div>
      </div>

      <section className="block">
        <h2>이런 앱이에요</h2>
        <div className="features">
          <div className="feature">
            <strong>화면 위를 돌아다녀요</strong>
            <p>작업하는 창 위를 걷고, 벽을 타고, 마우스에 매달려요. 쓰다듬거나 밥을 주면 자라요.</p>
          </div>
          <div className="feature">
            <strong>모으고 꾸며요</strong>
            <p>뽑기로 동물 31종과 꾸미기 48종을 모아요. 모자와 목도리를 입히고, 곁을 따라다니는 소품도 달아 줘요.</p>
          </div>
          <div className="feature">
            <strong>친구와 같이 놀아요</strong>
            <p>GitHub 아이디로 친구를 맺고, 친구 펫을 내 펫 옆에 데리고 다니고, 경매장에서 사고팔아요.</p>
          </div>
          <div className="feature">
            <strong>개발할 때 도움도 줘요</strong>
            <p>로컬 페이지를 열어 두면 접근성 같은 문제를 찾아 알려 주고, 가끔 프론트엔드 지식을 하나씩 알려 줘요.</p>
          </div>
        </div>
      </section>

      <section className="block" id="install">
        <h2>설치하기</h2>
        <div className="install">
          <div className="install-card">
            <h3>Windows</h3>
            <p className="muted">Windows 10/11 (64비트). 관리자 권한이나 Node.js 가 필요 없어요.</p>
            {dl(rel?.windows, rel ? `설치 파일 받기 (v${rel.version})` : '설치 파일 받기')}
            <ol>
              <li>받은 <code>Setup-….exe</code> 를 실행해요.</li>
              <li>"Windows의 PC 보호" 창이 뜨면 <b>추가 정보 → 실행</b> 을 눌러요. 서명하지 않은 개인 프로젝트라 나오는 경고예요.</li>
              <li>설치가 끝나면 펫이 화면에 나타나요.</li>
            </ol>
          </div>
          <div className="install-card">
            <h3>
              macOS <span className="tag">시험판</span>
            </h3>
            <p className="muted">Apple Silicon 과 Intel 모두 있어요.</p>
            <div className="btn-row">
              {dl(rel?.macArm, 'Apple Silicon')}
              {dl(rel?.macIntel, 'Intel')}
            </div>
            <ol>
              <li>zip 을 풀고 앱을 <b>응용 프로그램</b> 폴더로 옮겨요.</li>
              <li>처음 열 때 막히면 앱을 우클릭해서 <b>열기</b> 를 누르거나, <b>시스템 설정 → 개인정보 보호 및 보안</b> 에서 <b>그래도 열기</b> 를 눌러요.</li>
            </ol>
          </div>
        </div>
        <p className="muted">새 버전이 나오면 앱이 알려 주고 자동으로 받아 둬요. 로그인하지 않아도 모든 기능을 쓸 수 있어요.</p>
      </section>

      <section className="block">
        <h2>시작하기</h2>
        <ol className="steps">
          <li><b>펫을 우클릭해요.</b> 쓰다듬기·밥 주기·놀기, 설정, 친구, 경매장이 모두 이 메뉴에 있어요.</li>
          <li><b>GitHub 로 로그인해요.</b> 메뉴의 <b>온라인 탭 → GitHub 로그인</b>. 로그인하면 뽑기와 친구, 랭킹을 쓰고, 어느 PC 에서든 같은 펫을 이어서 키워요.</li>
          <li><b>뽑기권을 모아요.</b> 출석하고, 켜 두고, 돌봐 주면 받아요. 매일 미션을 채우면 더 받아요.</li>
          <li><b>이 사이트에서 구경해요.</b> 위의 <b>내 컬렉션 · 친구 · 랭킹</b> 에서 내 도감과 친구를 볼 수 있어요.</li>
        </ol>
        <form
          className="search"
          onSubmit={(e) => {
            e.preventDefault();
            const n = name.trim().replace(/^@/, '');
            if (n) go(`/u/${encodeURIComponent(n)}`);
          }}
        >
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="GitHub 이름으로 친구 펫 보기" maxLength={39} aria-label="GitHub 이름" />
          <button className="btn" type="submit">보기</button>
        </form>
      </section>

      <section className="block">
        <h2>자주 묻는 것</h2>
        <details>
          <summary>내 정보는 어떻게 되나요?</summary>
          <p>
            로그인하지 않으면 펫 기록은 내 PC 안에만 있어요. 로그인하면 GitHub 이름·아바타와 진행 기록이 서버에 저장돼요. 이메일은 저장하지 않아요. 자세한 내용은{' '}
            <a href={`${REPO_URL}#개인정보와-안전`} target="_blank" rel="noreferrer">README</a> 에 있어요.
          </p>
        </details>
        <details>
          <summary>오류 정보를 보내나요?</summary>
          <p>기본은 꺼져 있어요. 설정에서 직접 켠 경우에만 오류 종류와 횟수만 익명으로 보내요.</p>
        </details>
        <details>
          <summary>펫이 안 보여요.</summary>
          <p>트레이(작업 표시줄 오른쪽 아래) 아이콘을 눌러 메뉴를 열어 보세요. 펫이 화면 밖에 있으면 메뉴에서 위치를 되돌릴 수 있어요.</p>
        </details>
        <p className="muted">
          <a href={REPO_URL} target="_blank" rel="noreferrer">GitHub 저장소</a> · <a href={`${REPO_URL}/issues`} target="_blank" rel="noreferrer">문제 알리기</a>
        </p>
      </section>
    </>
  );
}
