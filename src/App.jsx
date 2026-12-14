import { useState, useEffect } from "react";
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  writeBatch,
} from "firebase/firestore";
import { db } from "./firebase";
import "./style.css";

const MONTH_THEMES = {
  1: {
    className: "theme-winter",
    particles: ["❄️", "✨", "⛄", "🤍"],
    horizon: ["⛄", "🌲", "❄️", "🏔️", "✨"],
    label: "1월 눈부신 새해",
  },
  2: {
    className: "theme-winter",
    particles: ["❄️", "💖", "✨", "🌨️"],
    horizon: ["⛄", "🌲", "💝", "🌲", "✨"],
    label: "2월 반짝이는 설원",
  },
  3: {
    className: "theme-spring",
    particles: ["🌸", "🦋", "🌱", "✨"],
    horizon: ["🌷", "🌱", "🦋", "🌼", "🌸"],
    label: "3월 설레는 봄바람",
  },
  4: {
    className: "theme-spring",
    particles: ["🌸", "🌷", "✨", "🐝"],
    horizon: ["🌸", "🌳", "🌷", "🎶", "🌸"],
    label: "4월 찬란한 벚꽃축제",
  },
  5: {
    className: "theme-spring",
    particles: ["🌿", "🌼", "☀️", "🦋"],
    horizon: ["🌻", "🌳", "🎈", "🌳", "🌼"],
    label: "5월 푸르른 햇살축제",
  },
  6: {
    className: "theme-summer",
    particles: ["✨", "💧", "🌈", "🍀"],
    horizon: ["🌴", "🌈", "⛵", "🌊", "☀️"],
    label: "6월 싱그러운 초여름",
  },
  7: {
    className: "theme-summer",
    particles: ["☀️", "🌊", "✨", "🐬"],
    horizon: ["🏖️", "🌴", "🐬", "⛵", "☀️"],
    label: "7월 눈부신 바다",
  },
  8: {
    className: "theme-summer",
    particles: ["🌻", "✨", "🌈", "💫"],
    horizon: ["🌻", "🌴", "🎆", "🌈", "🌻"],
    label: "8월 찬란한 한여름",
  },
  9: {
    className: "theme-autumn",
    particles: ["🌼", "✨", "🌾", "🦋"],
    horizon: ["🌾", "🌳", "🌼", "🎶", "🌾"],
    label: "9월 황금빛 들판",
  },
  10: {
    className: "theme-autumn",
    particles: ["🍁", "🍂", "✨", "🌻"],
    horizon: ["🍁", "🌲", "🎈", "🍂", "🍁"],
    label: "10월 눈부신 단풍축제",
  },
  11: {
    className: "theme-autumn",
    particles: ["🍂", "✨", "💛", "🍁"],
    horizon: ["🍂", "🌳", "🎶", "🌲", "✨"],
    label: "11월 따스한 황금햇살",
  },
  12: {
    className: "theme-december",
    particles: ["❄️", "🎅", "🎄", "🎁", "✨", "🎶"],
    horizon: ["🎄", "🎅", "⛄", "🎁", "🦌", "🎄"],
    label: "12월 산타와 흰눈 축제",
  },
};

// 시작일~종료일 사이의 모든 YYYY-MM-DD 배열 생성 (로컬 시간 기준)
function getDateRangeList(startStr, endStr) {
  const [sy, sm, sd] = startStr.split("-").map(Number);
  const [ey, em, ed] = endStr.split("-").map(Number);
  const start = new Date(sy, sm - 1, sd);
  const end = new Date(ey, em - 1, ed);

  if (end < start) return [startStr];

  const dates = [];
  const cur = new Date(start);
  while (cur <= end) {
    const y = cur.getFullYear();
    const m = String(cur.getMonth() + 1).padStart(2, "0");
    const d = String(cur.getDate()).padStart(2, "0");
    dates.push(`${y}-${m}-${d}`);
    cur.setDate(cur.getDate() + 1);
  }
  return dates;
}

export default function App() {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth() + 1);
  const [events, setEvents] = useState([]);
  const [selectedDate, setSelectedDate] = useState(null);
  const [endDate, setEndDate] = useState("");
  const [owner, setOwner] = useState("tchaikop");
  const [title, setTitle] = useState("");

  useEffect(() => {
    const q = query(collection(db, "schedules"));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      setEvents(list);
    });
    return () => unsubscribe();
  }, []);

  const currentTheme = MONTH_THEMES[month];
  useEffect(() => {
    document.body.className = currentTheme.className;
  }, [currentTheme]);

  const firstDay = new Date(year, month - 1, 1).getDay();
  const daysInMonth = new Date(year, month, 0).getDate();
  const cells = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const changeMonth = (diff) => {
    let nextMonth = month + diff;
    let nextYear = year;
    if (nextMonth > 12) { nextMonth = 1; nextYear += 1; }
    if (nextMonth < 1) { nextMonth = 12; nextYear -= 1; }
    setYear(nextYear);
    setMonth(nextMonth);
  };

  const formatDateStr = (d) =>
    `${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

  const openDateModal = (dateStr) => {
    setSelectedDate(dateStr);
    setEndDate(dateStr);
    setTitle("");
  };

  // 구간 날짜 일괄 등록 (Batch 처리)
  const handleAddEvent = async (e) => {
    e.preventDefault();
    if (!title.trim() || !selectedDate) return;

    const targetEnd = endDate && endDate >= selectedDate ? endDate : selectedDate;
    const dateList = getDateRangeList(selectedDate, targetEnd);
    const groupId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const batch = writeBatch(db);
    dateList.forEach((dateStr) => {
      const newRef = doc(collection(db, "schedules"));
      batch.set(newRef, {
        date: dateStr,
        owner,
        title: title.trim(),
        groupId: dateList.length > 1 ? groupId : null,
        rangeLabel: dateList.length > 1 ? `${selectedDate} ~ ${targetEnd}` : null,
        createdAt: Date.now(),
      });
    });

    await batch.commit();
    setTitle("");
  };

  // 하루만 개별 삭제
  const handleDeleteSingle = async (id) => {
    await deleteDoc(doc(db, "schedules", id));
  };

  // 같은 구간으로 일괄 등록된 일정 전체 삭제
  const handleDeleteGroup = async (groupId) => {
    const targets = events.filter((ev) => ev.groupId === groupId);
    const batch = writeBatch(db);
    targets.forEach((ev) => {
      batch.delete(doc(db, "schedules", ev.id));
    });
    await batch.commit();
  };

  const selectedDayEvents = events.filter((ev) => ev.date === selectedDate);
  const selectedRangeCount =
    selectedDate && endDate ? getDateRangeList(selectedDate, endDate).length : 1;

  return (
    <>
      <div className="sunburst-glow" />

      <div className="particles">
        {Array.from({ length: 18 }).map((_, idx) => (
          <span
            key={idx}
            className="particle"
            style={{
              left: `${(idx * 5.7) % 100}%`,
              animationDuration: `${6 + (idx % 5) * 1.8}s`,
              animationDelay: `${(idx % 4) * 1.1}s`,
            }}
          >
            {currentTheme.particles[idx % currentTheme.particles.length]}
          </span>
        ))}
      </div>

      <div className="festive-horizon">
        {currentTheme.horizon.map((item, idx) => (
          <span key={idx} className="horizon-item">{item}</span>
        ))}
      </div>

      <div className="app-container">
        <div className="header-card">
          <button className="nav-btn" onClick={() => changeMonth(-1)}>◀</button>
          <div style={{ textAlign: "center" }}>
            <div className="month-title">{year}년 {month}월</div>
            <div style={{ fontSize: "0.82rem", color: "#475569", fontWeight: 600, marginTop: "3px" }}>
              {currentTheme.particles[0]} {currentTheme.label} · 차이콥(파랑) & 김근희(분홍)
            </div>
          </div>
          <button className="nav-btn" onClick={() => changeMonth(1)}>▶</button>
        </div>

        <div className="weekdays">
          {["일", "월", "화", "수", "목", "금", "토"].map((w, i) => (
            <div key={w} style={{ color: i === 0 ? "#ef4444" : i === 6 ? "#2563eb" : "#334155" }}>
              {w}
            </div>
          ))}
        </div>

        <div className="calendar-grid">
          {cells.map((day, index) => {
            if (!day) return <div key={`empty-${index}`} className="day-cell empty" />;
            const dateStr = formatDateStr(day);
            const dayEvents = events.filter((ev) => ev.date === dateStr);
            const hasJoint = dayEvents.some((ev) => ev.owner === "joint");

            return (
              <div
                key={dateStr}
                className={`day-cell ${hasJoint ? "joint-day" : ""}`}
                onClick={() => openDateModal(dateStr)}
              >
                <div className="day-number">{day}</div>
                {hasJoint && <span className="joint-badge-star">✨</span>}
                {dayEvents.map((ev) => (
                  <div key={ev.id} className={`event-pill owner-${ev.owner}`}>
                    {ev.title}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>

      {selectedDate && (
        <div className="modal-backdrop" onClick={() => setSelectedDate(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3>📅 일정 등록 및 확인</h3>
              <button
                onClick={() => setSelectedDate(null)}
                style={{ border: "none", background: "none", fontSize: "1.2rem", cursor: "pointer" }}
              >
                ✕
              </button>
            </div>

            {/* 날짜 구간 일괄 선택 영역 */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                marginTop: "12px",
                background: "#f8fafc",
                padding: "8px 10px",
                borderRadius: "12px",
                border: "1px solid #e2e8f0",
                fontSize: "0.85rem",
              }}
            >
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => {
                  setSelectedDate(e.target.value);
                  if (endDate < e.target.value) setEndDate(e.target.value);
                }}
                style={{
                  flex: 1,
                  border: "1px solid #cbd5e1",
                  borderRadius: "8px",
                  padding: "5px 6px",
                  fontSize: "0.82rem",
                }}
              />
              <span style={{ fontWeight: 700, color: "#64748b" }}>~</span>
              <input
                type="date"
                value={endDate}
                min={selectedDate}
                onChange={(e) => setEndDate(e.target.value)}
                style={{
                  flex: 1,
                  border: "1px solid #cbd5e1",
                  borderRadius: "8px",
                  padding: "5px 6px",
                  fontSize: "0.82rem",
                }}
              />
            </div>
            {selectedRangeCount > 1 && (
              <div style={{ fontSize: "0.78rem", color: "#7c3aed", fontWeight: 700, marginTop: "4px" }}>
                ✨ 총 {selectedRangeCount}일 구간에 일괄 등록됩니다
              </div>
            )}

            <div className="owner-selector">
              <button
                type="button"
                className={`owner-btn ${owner === "tchaikop" ? "active-tchaikop" : ""}`}
                onClick={() => setOwner("tchaikop")}
              >
                🔵 차이콥
              </button>
              <button
                type="button"
                className={`owner-btn ${owner === "geunhee" ? "active-geunhee" : ""}`}
                onClick={() => setOwner("geunhee")}
              >
                🩷 김근희
              </button>
              <button
                type="button"
                className={`owner-btn ${owner === "joint" ? "active-joint" : ""}`}
                onClick={() => setOwner("joint")}
              >
                ✨ 공동일정
              </button>
            </div>

            <form onSubmit={handleAddEvent}>
              <input
                className="input-text"
                placeholder="일정 내용을 입력하세요 (예: 제주도 여행, 금식 기간)"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <button type="submit" className="save-btn">
                {selectedRangeCount > 1
                  ? `${selectedRangeCount}일 구간 일괄 등록하기`
                  : "일정 등록하기"}
              </button>
            </form>

            <div style={{ marginTop: "14px", maxHeight: "200px", overflowY: "auto" }}>
              {selectedDayEvents.map((ev) => (
                <div key={ev.id} className={`event-list-item owner-${ev.owner}`}>
                  <div style={{ flex: 1 }}>
                    <div>
                      {ev.owner === "tchaikop" ? "[차이콥] " : ev.owner === "geunhee" ? "[김근희] " : "[공동] "}
                      {ev.title}
                    </div>
                    {ev.rangeLabel && (
                      <div style={{ fontSize: "0.72rem", opacity: 0.9, marginTop: "2px" }}>
                        구간: {ev.rangeLabel}
                      </div>
                    )}
                  </div>
                  <div style={{ display: "flex", gap: "4px" }}>
                    <button
                      onClick={() => handleDeleteSingle(ev.id)}
                      style={{
                        background: "rgba(0,0,0,0.25)",
                        color: "#fff",
                        border: "none",
                        borderRadius: "6px",
                        padding: "4px 7px",
                        fontSize: "0.75rem",
                        cursor: "pointer",
                      }}
                    >
                      이날만 삭제
                    </button>
                    {ev.groupId && (
                      <button
                        onClick={() => handleDeleteGroup(ev.groupId)}
                        style={{
                          background: "rgba(220, 38, 38, 0.85)",
                          color: "#fff",
                          border: "none",
                          borderRadius: "6px",
                          padding: "4px 7px",
                          fontSize: "0.75rem",
                          cursor: "pointer",
                        }}
                      >
                        전체삭제
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
