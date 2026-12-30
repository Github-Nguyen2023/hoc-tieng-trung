(() => {
  const b1 = window.LESSON1_DATA;
  const b2_6 = window.LESSONS_B2_B6 || {};
  if (!b1) {
    alert("Không tìm thấy dữ liệu bài học (data/lesson1.js).");
    return;
  }

  const LESSONS = {
    B1: {
      ...b1,
      categories: {
        pronouns: "Đại từ & Xưng hô",
        greetings: "Chào hỏi & Cảm ơn",
        nationality: "Quốc tịch",
        numbers: "Số & SĐT",
      },
    },
    ...b2_6,
  };

  const LESSON_ORDER = ["B1", "B2", "B3", "B4", "B5", "B6", "B7"].filter((id) => LESSONS[id]);

  // --- State & Storage ---
  const STORAGE_KEY = "zh_app_all_lessons_v1";
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
  const state = {
    lessonId: saved.lastLesson && LESSONS[saved.lastLesson] ? saved.lastLesson : "B1",
    activeTab: "pinyin",
    speed: 1.0,
    showPinyin: true,
    vocabCategory: "all",
    vocabIndex: 0,
    flipped: false,
    mastered: new Set(saved.mastered || []),
    review: new Set(saved.review || []),
    fuxiIndex: 0,
    fuxiTargetTone: 0,
    quizIndex: 0,
    quizScore: 0,
    quizAnswered: 0,
    quizLocked: false,
    selectedChar: b1.strokeCharacters[0].char,
    writer: null,
  };

  function currentLesson() {
    return LESSONS[state.lessonId];
  }

  function saveProgress() {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        lastLesson: state.lessonId,
        mastered: [...state.mastered],
        review: [...state.review],
      })
    );
    updateProgressUI();
  }

  function updateProgressUI() {
    const lesson = currentLesson();
    const masteredInLesson = lesson.vocab.filter((v) => state.mastered.has(v.id)).length;
    document.getElementById("mastered-count").textContent = masteredInLesson;
    document.getElementById("total-vocab-count").textContent = lesson.vocab.length;
  }

  // --- Speech Synthesis (zh-CN) ---
  let zhVoice = null;
  function initVoices() {
    if (!("speechSynthesis" in window)) {
      document.getElementById("speech-warning").classList.remove("hidden");
      return;
    }
    const voices = window.speechSynthesis.getVoices();
    zhVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith("zh-cn")) ||
      voices.find((v) => v.lang.toLowerCase().startsWith("zh")) ||
      null;

    if (voices.length > 0 && !zhVoice) {
      document.getElementById("speech-warning").classList.remove("hidden");
    } else if (zhVoice) {
      document.getElementById("speech-warning").classList.add("hidden");
    }
  }

  if ("speechSynthesis" in window) {
    initVoices();
    window.speechSynthesis.onvoiceschanged = initVoices;
  }

  let dialogueToken = 0;
  let dialogueTimer = null;

  function stopDialoguePlayback() {
    dialogueToken += 1;
    if (dialogueTimer) {
      clearTimeout(dialogueTimer);
      dialogueTimer = null;
    }
    document.querySelectorAll(".dialogue-line").forEach((el) => el.classList.remove("speaking"));
  }

  function speak(text, onEnd) {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "zh-CN";
    if (zhVoice) utter.voice = zhVoice;
    utter.rate = state.speed;
    if (onEnd) utter.onend = onEnd;
    window.speechSynthesis.speak(utter);
  }

  // --- Lesson Switcher (Left Sidebar: 3 Parts x 3 Lessons = 9 Lessons) ---
  const STAGES = [
    { id: "s1", title: "Phần 1: Nền tảng & Thời gian", lessons: ["B1", "B2", "B3"] },
    { id: "s2", title: "Phần 2: Đời sống hàng ngày", lessons: ["B4", "B5", "B6"] },
    { id: "s3", title: "Phần 3: Di chuyển & Mở rộng", lessons: ["B7", "B8", "B9"] },
  ];
  const collapsedStages = new Set();

  function renderLessonSwitcher() {
    const el = document.getElementById("lesson-switcher");
    let totalDone = 0;
    let totalAll = 0;

    for (const id of LESSON_ORDER) {
      const l = LESSONS[id];
      totalDone += l.vocab.filter((v) => state.mastered.has(v.id)).length;
      totalAll += l.vocab.length;
    }

    el.innerHTML = STAGES.map((stage) => {
      const isCollapsed = collapsedStages.has(stage.id);
      const itemsHtml = stage.lessons
        .map((id) => {
          const l = LESSONS[id];
          if (!l) {
            const num = id.replace("B", "");
            return `
              <button class="lesson-pill upcoming" type="button" disabled title="Chưa có file PDF Bài ${num}">
                <div class="lesson-pill-top">
                  <span>Bài ${num}: Chờ tài liệu</span>
                  <span class="muted">Sắp có</span>
                </div>
              </button>
            `;
          }
          const titleMatch = l.meta.title.match(/^(Bài \d+):\s*([^(]+)/);
          const label = titleMatch ? titleMatch[1] : id;
          const hanziTopic = titleMatch ? titleMatch[2].trim() : l.meta.title;
          const done = l.vocab.filter((v) => state.mastered.has(v.id)).length;
          const total = l.vocab.length;
          const pct = total ? Math.round((done / total) * 100) : 0;

          return `
            <button class="lesson-pill ${id === state.lessonId ? "active" : ""}" type="button" data-lesson="${id}">
              <div class="lesson-pill-top">
                <span>${label}: <span class="hanzi-inline">${hanziTopic}</span></span>
                <span>${done}/${total}</span>
              </div>
              <div class="lesson-progress-track">
                <div class="lesson-progress-fill" style="width:${pct}%"></div>
              </div>
            </button>
          `;
        })
        .join("");

      return `
        <div class="stage-group ${isCollapsed ? "collapsed" : ""}" data-stage="${stage.id}">
          <button class="stage-header" type="button">
            <span>${stage.title}</span>
            <span>${isCollapsed ? "▸" : "▾"}</span>
          </button>
          <div class="stage-items" ${isCollapsed ? "hidden" : ""}>${itemsHtml}</div>
        </div>
      `;
    }).join("");

    const totalBadge = document.getElementById("total-mastered-badge");
    if (totalBadge) {
      totalBadge.textContent = `${totalDone}/${totalAll} từ`;
    }

    el.querySelectorAll(".stage-header").forEach((hdr) => {
      hdr.addEventListener("click", () => {
        const stId = hdr.parentElement.dataset.stage;
        if (collapsedStages.has(stId)) collapsedStages.delete(stId);
        else collapsedStages.add(stId);
        renderLessonSwitcher();
      });
    });

    el.querySelectorAll(".lesson-pill[data-lesson]").forEach((btn) => {
      btn.addEventListener("click", () => {
        switchLesson(btn.dataset.lesson);
        closeMobileSidebar();
      });
    });
  }

  function openMobileSidebar() {
    document.getElementById("lesson-sidebar").classList.add("open");
    document.getElementById("sidebar-backdrop").classList.add("open");
  }

  function closeMobileSidebar() {
    document.getElementById("lesson-sidebar").classList.remove("open");
    document.getElementById("sidebar-backdrop").classList.remove("open");
  }

  const sidebarToggle = document.getElementById("sidebar-toggle");
  if (sidebarToggle) sidebarToggle.addEventListener("click", openMobileSidebar);
  const sidebarClose = document.getElementById("sidebar-close");
  if (sidebarClose) sidebarClose.addEventListener("click", closeMobileSidebar);
  const sidebarBackdrop = document.getElementById("sidebar-backdrop");
  if (sidebarBackdrop) sidebarBackdrop.addEventListener("click", closeMobileSidebar);

  const warnClose = document.getElementById("speech-warning-close");
  if (warnClose) {
    warnClose.addEventListener("click", () => {
      document.getElementById("speech-warning").classList.add("hidden");
    });
  }

  function switchLesson(lessonId) {
    if (!LESSONS[lessonId]) return;
    stopDialoguePlayback();
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    state.lessonId = lessonId;
    state.vocabCategory = "all";
    state.vocabIndex = 0;
    state.flipped = false;
    state.quizIndex = 0;
    state.quizScore = 0;
    state.quizAnswered = 0;
    state.selectedChar = LESSONS[lessonId].strokeCharacters[0].char;
    state.writer = null;

    if (lessonId !== "B1" && state.activeTab === "pinyin") {
      activateTab("vocab");
    }

    saveProgress();
    renderActiveLesson();
  }

  function renderActiveLesson() {
    const lesson = currentLesson();
    const lessonNum = state.lessonId.replace("B", "");
    const badgeEl = document.getElementById("lesson-badge");
    if (badgeEl) badgeEl.textContent = `Bài ${lessonNum} / 9`;
    document.getElementById("lesson-title").textContent = lesson.meta.title;
    document.getElementById("lesson-subtitle").textContent = lesson.meta.subtitle;

    renderLessonSwitcher();
    updateProgressUI();
    renderVocabFilters();
    renderFlashcard();
    renderWritingSelector();
    if (state.activeTab === "writing") {
      initWriter(state.selectedChar);
    }
    renderBuilder();
    renderPatterns();
    renderDialogue();
    renderQuiz();
  }

  // --- Navigation Tabs ---
  function activateTab(tabName) {
    state.activeTab = tabName;
    document.querySelectorAll(".tab-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === tabName);
    });
    document.querySelectorAll(".tab-panel").forEach((p) => {
      p.classList.toggle("active", p.id === `tab-${tabName}`);
    });
    if (tabName === "writing" && !state.writer) {
      initWriter(state.selectedChar);
    }
  }

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => activateTab(btn.dataset.tab));
  });

  document.getElementById("speed-toggle").addEventListener("click", () => {
    state.speed = state.speed === 1.0 ? 0.7 : 1.0;
    document.getElementById("speed-label").textContent =
      state.speed === 1.0 ? "Thường (1.0x)" : "Chậm (0.7x)";
  });

  // --- TAB 1: Pinyin & Tones ---
  function renderPinyinTab() {
    const tonesGrid = document.getElementById("tones-grid");
    tonesGrid.innerHTML = b1.pinyin.tones
      .map(
        (t) => `
      <button class="tone-card" type="button" data-speak="${t.hanzi}">
        <div class="badge">${t.name}</div>
        <div class="tone-example">${t.example} <span class="hanzi-inline">(${t.hanzi})</span></div>
        <div><strong>Nghĩa:</strong> ${t.meaning}</div>
        <p class="muted" style="margin:6px 0 0">${t.desc}</p>
      </button>
    `
      )
      .join("");

    tonesGrid.querySelectorAll("[data-speak]").forEach((el) => {
      el.addEventListener("click", () => speak(el.dataset.speak));
    });

    const sandhi = b1.pinyin.toneSandhi;
    document.getElementById("sandhi-box").innerHTML = `
      <div class="row-between" style="margin-bottom:6px">
        <strong>${sandhi.title}</strong>
        <button class="btn btn-sm primary" type="button" id="sandhi-speak">🔊 Nghe "${sandhi.example.hanzi}"</button>
      </div>
      <div>${sandhi.rule}</div>
      <div style="margin-top:6px">
        Ví dụ: <code>${sandhi.example.original}</code> → <strong style="color:var(--primary)">${sandhi.example.spoken}</strong>
        (<span class="hanzi-inline">${sandhi.example.hanzi}</span> — ${sandhi.example.meaning})
      </div>
    `;
    document.getElementById("sandhi-speak").addEventListener("click", () => speak(sandhi.example.hanzi));

    const initialsEl = document.getElementById("initials-container");
    initialsEl.innerHTML = b1.pinyin.initials
      .map(
        (grp) => `
      <div class="phonetic-group-title">${grp.group}</div>
      <div class="chip-grid">
        ${grp.items
          .map(
            (item) => `
          <button class="sound-chip" type="button" data-hanzi="${item.hanzi}" data-tip="${item.symbol} (ví dụ: ${item.sample} - ${item.hanzi}): ${item.tip}">
            ${item.symbol}
          </button>
        `
          )
          .join("")}
      </div>
    `
      )
      .join("");

    const finalsEl = document.getElementById("finals-container");
    finalsEl.innerHTML = b1.pinyin.finals
      .map(
        (f) => `
      <button class="sound-chip" type="button" data-hanzi="${f.sample}" data-tip="${f.symbol}: ${f.tip}">
        ${f.symbol}
      </button>
    `
      )
      .join("");

    document.querySelectorAll(".sound-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        speak(chip.dataset.hanzi);
        document.getElementById("phonetic-tip").textContent = chip.dataset.tip;
      });
    });

    const twisterEl = document.getElementById("tongue-twister-list");
    twisterEl.innerHTML = b1.pinyin.tongueTwister.lines
      .map(
        (line) => `
      <div class="twister-item" data-speak="${line.hanzi}">
        <div>
          <span class="hanzi-sm">${line.hanzi}</span>
          <span class="pinyin-sm" style="margin-left:8px">${line.pinyin}</span>
        </div>
        <span class="muted">${line.meaning} 🔊</span>
      </div>
    `
      )
      .join("");
    twisterEl.querySelectorAll("[data-speak]").forEach((item) => {
      item.addEventListener("click", () => speak(item.dataset.speak));
    });

    setupFuxiQuestion();
  }

  function setupFuxiQuestion() {
    const word = b1.pinyin.fuxiWords[state.fuxiIndex % b1.pinyin.fuxiWords.length];
    state.fuxiTargetTone = Math.floor(Math.random() * 4);
    const feedback = document.getElementById("fuxi-feedback");
    feedback.textContent = "";
    feedback.className = "feedback";

    const optionsEl = document.getElementById("fuxi-options");
    optionsEl.innerHTML = word.tones
      .map(
        (toneText, idx) => `
      <button class="quiz-opt" type="button" data-tone-idx="${idx}">
        <strong>${toneText}</strong> <span class="muted">(Thanh ${idx + 1} — ${word.hanzi[idx]})</span>
      </button>
    `
      )
      .join("");

    optionsEl.querySelectorAll(".quiz-opt").forEach((btn) => {
      btn.addEventListener("click", () => {
        const picked = Number(btn.dataset.toneIdx);
        optionsEl.querySelectorAll(".quiz-opt").forEach((b) => (b.disabled = true));
        if (picked === state.fuxiTargetTone) {
          btn.classList.add("correct");
          feedback.textContent = "Chính xác! Bạn nghe đúng thanh điệu rồi.";
          feedback.className = "feedback ok";
        } else {
          btn.classList.add("wrong");
          optionsEl
            .querySelector(`[data-tone-idx="${state.fuxiTargetTone}"]`)
            .classList.add("correct");
          feedback.textContent = `Chưa đúng. Đáp án là ${word.tones[state.fuxiTargetTone]} (Thanh ${state.fuxiTargetTone + 1}).`;
          feedback.className = "feedback err";
        }
      });
    });
  }

  document.getElementById("fuxi-play").addEventListener("click", () => {
    const word = b1.pinyin.fuxiWords[state.fuxiIndex % b1.pinyin.fuxiWords.length];
    speak(word.hanzi[state.fuxiTargetTone]);
  });

  document.getElementById("fuxi-next").addEventListener("click", () => {
    state.fuxiIndex = (state.fuxiIndex + 1) % b1.pinyin.fuxiWords.length;
    setupFuxiQuestion();
  });

  // --- TAB 2: Vocabulary Flashcards ---
  function renderVocabFilters() {
    const lesson = currentLesson();
    const container = document.getElementById("vocab-filters");
    const cats = Object.entries(lesson.categories || {});
    const reviewCount = lesson.vocab.filter((v) => state.review.has(v.id)).length;
    container.innerHTML = `
      <button class="chip ${state.vocabCategory === "all" ? "active" : ""}" data-cat="all" type="button">Tất cả</button>
      ${cats
        .map(
          ([key, label]) => `
        <button class="chip ${state.vocabCategory === key ? "active" : ""}" data-cat="${key}" type="button">${label}</button>
      `
        )
        .join("")}
      <button class="chip ${state.vocabCategory === "review" ? "active" : ""}" data-cat="review" type="button">Cần ôn lại (${reviewCount})</button>
    `;
  }

  function getFilteredVocab() {
    const lesson = currentLesson();
    if (state.vocabCategory === "all") return lesson.vocab;
    if (state.vocabCategory === "review") {
      return lesson.vocab.filter((v) => state.review.has(v.id));
    }
    return lesson.vocab.filter((v) => v.category === state.vocabCategory);
  }

  function renderFlashcard() {
    const lesson = currentLesson();
    const list = getFilteredVocab();
    const actionBtns = ["fc-prev", "fc-next", "fc-speak", "fc-speak-ex", "fc-review", "fc-master"];

    if (list.length === 0) {
      document.getElementById("fc-category").textContent = "Cần ôn lại";
      document.getElementById("fc-index").textContent = "0 / 0";
      document.getElementById("fc-hanzi").textContent = "—";
      document.getElementById("fc-pinyin").textContent = "";
      document.getElementById("fc-pinyin").classList.add("hidden");
      document.getElementById("fc-meaning").textContent = "Chưa có từ nào cần ôn trong bài này.";
      document.getElementById("fc-meaning").classList.remove("hidden");
      document.getElementById("fc-example").classList.add("hidden");
      document.querySelector(".flashcard-hint").classList.add("hidden");
      actionBtns.forEach((id) => (document.getElementById(id).disabled = true));
      renderVocabFilters();
      renderVocabGrid([]);
      return;
    }

    document.querySelector(".flashcard-hint").classList.remove("hidden");
    actionBtns.forEach((id) => (document.getElementById(id).disabled = false));
    if (state.vocabIndex >= list.length) state.vocabIndex = 0;
    if (state.vocabIndex < 0) state.vocabIndex = list.length - 1;
    const item = list[state.vocabIndex];

    document.getElementById("fc-category").textContent =
      (lesson.categories && lesson.categories[item.category]) || "Từ vựng";
    document.getElementById("fc-index").textContent = `${state.vocabIndex + 1} / ${list.length}`;
    document.getElementById("fc-hanzi").textContent = item.hanzi;

    const pinyinEl = document.getElementById("fc-pinyin");
    pinyinEl.textContent = item.pinyin;
    pinyinEl.classList.toggle("hidden", !state.showPinyin);

    document.getElementById("fc-meaning").textContent = item.meaning;
    document.getElementById("fc-ex-hanzi").textContent = item.example;
    document.getElementById("fc-ex-pinyin").textContent = item.examplePinyin;
    document.getElementById("fc-ex-meaning").textContent = item.exampleMeaning;

    document.getElementById("fc-meaning").classList.toggle("hidden", !state.flipped);
    document.getElementById("fc-example").classList.toggle("hidden", !state.flipped);

    document.getElementById("fc-review").textContent = state.review.has(item.id)
      ? "★ Đang đánh dấu ôn"
      : "🔖 Đánh dấu cần ôn";
    document.getElementById("fc-master").textContent = state.mastered.has(item.id)
      ? "✓ Đã thuộc (Bấm để bỏ)"
      : "✓ Đã thuộc";

    renderVocabFilters();
    renderVocabGrid(list);
  }

  function renderVocabGrid(list) {
    const grid = document.getElementById("vocab-list");
    if (list.length === 0) {
      grid.innerHTML = `<p class="muted" style="grid-column:1/-1;margin:4px 0">Bấm "🔖 Đánh dấu cần ôn" trên thẻ từ bất kỳ để thêm vào danh sách ôn tập.</p>`;
      return;
    }
    grid.innerHTML = list
      .map((v, idx) => {
        const cls = state.mastered.has(v.id)
          ? "mastered"
          : state.review.has(v.id)
          ? "review"
          : "";
        return `
        <button class="vocab-mini ${cls}" type="button" data-idx="${idx}">
          <div class="hanzi-sm">${v.hanzi}</div>
          ${state.showPinyin ? `<div class="pinyin-sm">${v.pinyin}</div>` : ""}
          <div class="muted">${v.meaning}</div>
        </button>
      `;
      })
      .join("");

    grid.querySelectorAll(".vocab-mini").forEach((el) => {
      el.addEventListener("click", () => {
        state.vocabIndex = Number(el.dataset.idx);
        state.flipped = true;
        renderFlashcard();
        speak(list[state.vocabIndex].hanzi);
      });
    });
  }

  document.getElementById("flashcard").addEventListener("click", () => {
    if (getFilteredVocab().length === 0) return;
    state.flipped = !state.flipped;
    renderFlashcard();
  });

  // Touch swipe on flashcard for mobile
  let touchStartX = 0;
  const fcEl = document.getElementById("flashcard");
  fcEl.addEventListener("touchstart", (e) => {
    touchStartX = e.changedTouches[0].clientX;
  }, { passive: true });
  fcEl.addEventListener("touchend", (e) => {
    if (getFilteredVocab().length === 0) return;
    const dx = e.changedTouches[0].clientX - touchStartX;
    if (Math.abs(dx) > 48) {
      state.vocabIndex += dx < 0 ? 1 : -1;
      state.flipped = false;
      renderFlashcard();
    }
  }, { passive: true });

  document.getElementById("fc-prev").addEventListener("click", () => {
    if (getFilteredVocab().length === 0) return;
    state.vocabIndex -= 1;
    state.flipped = false;
    renderFlashcard();
  });

  document.getElementById("fc-next").addEventListener("click", () => {
    if (getFilteredVocab().length === 0) return;
    state.vocabIndex += 1;
    state.flipped = false;
    renderFlashcard();
  });

  document.getElementById("fc-speak").addEventListener("click", () => {
    const list = getFilteredVocab();
    if (list.length) speak(list[state.vocabIndex].hanzi);
  });

  document.getElementById("fc-speak-ex").addEventListener("click", () => {
    const list = getFilteredVocab();
    if (list.length) speak(list[state.vocabIndex].example);
  });

  document.getElementById("fc-review").addEventListener("click", () => {
    const list = getFilteredVocab();
    if (!list.length) return;
    const item = list[state.vocabIndex];
    if (state.review.has(item.id)) state.review.delete(item.id);
    else state.review.add(item.id);
    saveProgress();
    renderLessonSwitcher();
    renderFlashcard();
  });

  document.getElementById("fc-master").addEventListener("click", () => {
    const list = getFilteredVocab();
    if (!list.length) return;
    const item = list[state.vocabIndex];
    if (state.mastered.has(item.id)) state.mastered.delete(item.id);
    else {
      state.mastered.add(item.id);
      state.review.delete(item.id);
    }
    saveProgress();
    renderLessonSwitcher();
    renderFlashcard();
  });

  document.getElementById("toggle-pinyin").addEventListener("change", (e) => {
    state.showPinyin = e.target.checked;
    renderFlashcard();
  });

  document.getElementById("vocab-filters").addEventListener("click", (e) => {
    const btn = e.target.closest(".chip");
    if (!btn) return;
    state.vocabCategory = btn.dataset.cat;
    state.vocabIndex = 0;
    state.flipped = false;
    renderVocabFilters();
    renderFlashcard();
  });

  // --- TAB 3: Stroke Order Writing ---
  function renderWritingSelector() {
    const lesson = currentLesson();
    const container = document.getElementById("stroke-char-list");
    container.innerHTML = lesson.strokeCharacters
      .map(
        (c) => `
      <button class="char-btn ${c.char === state.selectedChar ? "active" : ""}" type="button" data-char="${c.char}">
        ${c.char}
      </button>
    `
      )
      .join("");

    container.querySelectorAll(".char-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.selectedChar = btn.dataset.char;
        container.querySelectorAll(".char-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        initWriter(state.selectedChar);
      });
    });
  }

  function initWriter(char) {
    const lesson = currentLesson();
    const info = lesson.strokeCharacters.find((c) => c.char === char) || lesson.strokeCharacters[0];
    document.getElementById("writer-hanzi").textContent = info.char;
    document.getElementById("writer-pinyin").textContent = info.pinyin;
    document.getElementById("writer-meaning").textContent = info.meaning;
    document.getElementById("writer-status").textContent = "";

    const target = document.getElementById("hanzi-writer-target");
    target.innerHTML = "";

    if (typeof window.HanziWriter === "undefined") {
      target.innerHTML = `<div class="hanzi-xl" style="color:#94a3b8">${info.char}</div>`;
      document.getElementById("writer-status").textContent =
        "Không tải được thư viện nét viết (cần kết nối Internet để tải HanziWriter).";
      return;
    }

    state.writer = window.HanziWriter.create("hanzi-writer-target", info.char, {
      width: 240,
      height: 240,
      padding: 12,
      showOutline: true,
      strokeColor: "#1e293b",
      outlineColor: "#cbd5e1",
      drawingColor: "#c84b31",
      strokeAnimationSpeed: 1,
      delayBetweenStrokes: 180,
    });
  }

  document.getElementById("writer-animate").addEventListener("click", () => {
    if (state.writer) {
      document.getElementById("writer-status").textContent = "Đang trình chiếu thứ tự nét...";
      state.writer.animateCharacter({
        onComplete: () => {
          document.getElementById("writer-status").textContent = "Hoàn thành! Bấm 'Tự tô theo nét' để luyện tập.";
        },
      });
    }
  });

  document.getElementById("writer-quiz").addEventListener("click", () => {
    if (state.writer) {
      document.getElementById("writer-status").textContent = "Hãy tô từng nét trên ô vuông theo đúng thứ tự.";
      state.writer.quiz({
        onComplete: (summary) => {
          document.getElementById("writer-status").textContent =
            `Tuyệt vời! Bạn đã viết xong chữ "${state.selectedChar}" (sai ${summary.totalMistakes} nét).`;
        },
      });
    }
  });

  document.getElementById("writer-speak").addEventListener("click", () => {
    speak(state.selectedChar);
  });

  // --- TAB 4: Sentence Builder & Patterns ---
  const BUILDERS = {
    B1: {
      desc: "Ghép câu giới thiệu quốc tịch (是 / 不是 / 也是 / 吗).",
      fields: [
        { id: "s", label: "Chủ ngữ", options: [
          ["我|wǒ|Tôi", "我 (wǒ) - Tôi"],
          ["你|nǐ|Bạn", "你 (nǐ) - Bạn"],
          ["他|tā|Anh ấy", "他 (tā) - Anh ấy"],
          ["她|tā|Cô ấy", "她 (tā) - Cô ấy"],
          ["我们|wǒmen|Chúng tôi", "我们 (wǒmen) - Chúng tôi"],
        ]},
        { id: "p", label: "Thể câu", options: [
          ["pos", "Khẳng định: 是 (là)"],
          ["neg", "Phủ định: 不是 (không phải)"],
          ["also", "Cũng là: 也是 (cũng là)"],
          ["q", "Câu hỏi: 是 ... 吗？"],
        ]},
        { id: "c", label: "Quốc tịch", options: [
          ["越南人|Yuènán rén|người Việt Nam", "越南人 (Việt Nam)"],
          ["中国人|Zhōngguó rén|người Trung Quốc", "中国人 (Trung Quốc)"],
          ["美国人|Měiguó rén|người Mỹ", "美国人 (Mỹ)"],
          ["英国人|Yīngguó rén|người Anh", "英国人 (Anh)"],
          ["韩国人|Hánguó rén|người Hàn Quốc", "韩国人 (Hàn Quốc)"],
        ]},
      ],
      build(v) {
        const [sz, sp, sv] = v.s.split("|");
        const [cz, cp, cv] = v.c.split("|");
        if (v.p === "pos") return [`${sz}是${cz}。`, `${sp} shì ${cp}.`, `${sv} là ${cv}.`];
        if (v.p === "neg") return [`${sz}不是${cz}。`, `${sp} bú shì ${cp}.`, `${sv} không phải là ${cv}.`];
        if (v.p === "also") return [`${sz}也是${cz}。`, `${sp} yě shì ${cp}.`, `${sv} cũng là ${cv}.`];
        return [`${sz}是${cz}吗？`, `${sp} shì ${cp} ma?`, `${sv} có phải là ${cv} không?`];
      },
    },
    B2: {
      desc: "Ghép câu nói thời gian & thói quen hàng ngày: Chủ ngữ + Buổi + Giờ + Hoạt động.",
      fields: [
        { id: "p", label: "Buổi", options: [
          ["早上|zǎoshang|buổi sáng", "早上 (sáng sớm)"],
          ["上午|shàngwǔ|buổi sáng", "上午 (sáng 8-11h)"],
          ["下午|xiàwǔ|buổi chiều", "下午 (chiều)"],
          ["晚上|wǎnshang|buổi tối", "晚上 (tối)"],
        ]},
        { id: "t", label: "Giờ", options: [
          ["六点|liù diǎn|6 giờ", "6点 (6 giờ)"],
          ["七点半|qī diǎn bàn|7 giờ rưỡi", "7点半 (7 giờ rưỡi)"],
          ["两点|liǎng diǎn|2 giờ", "2点 (2 giờ)"],
          ["十一点|shíyī diǎn|11 giờ", "11点 (11 giờ)"],
        ]},
        { id: "a", label: "Hoạt động", options: [
          ["起床|qǐchuáng|thức dậy", "起床 (thức dậy)"],
          ["上班|shàngbān|đi làm", "上班 (đi làm)"],
          ["上课|shàngkè|vào học", "上课 (vào học)"],
          ["睡觉|shuìjiào|đi ngủ", "睡觉 (đi ngủ)"],
        ]},
      ],
      build(v) {
        const [pz, pp, pv] = v.p.split("|");
        const [tz, tp, tv] = v.t.split("|");
        const [az, ap, av] = v.a.split("|");
        return [`我${pz}${tz}${az}。`, `Wǒ ${pp} ${tp} ${ap}.`, `Tôi ${av} lúc ${tv} ${pv}.`];
      },
    },
    B3: {
      desc: "Ghép câu mua hàng với lượng từ chuẩn.",
      fields: [
        { id: "n", label: "Số lượng", options: [
          ["一|yì|1", "1"],
          ["两|liǎng|2", "2"],
          ["三|sān|3", "3"],
          ["五|wǔ|5", "5"],
        ]},
        { id: "item", label: "Món hàng", options: [
          ["杯咖啡|bēi kāfēi|ly cà phê", "杯咖啡 (ly cà phê)"],
          ["瓶矿泉水|píng kuàngquánshuǐ|chai nước khoáng", "瓶矿泉水 (chai nước)"],
          ["斤苹果|jīn píngguǒ|cân táo", "斤苹果 (cân táo)"],
          ["串葡萄|chuàn pútao|chùm nho", "串葡萄 (chùm nho)"],
        ]},
      ],
      build(v) {
        const [nz, np, nv] = v.n.split("|");
        const [iz, ip, iv] = v.item.split("|");
        return [`我要${nz}${iz}。`, `Wǒ yào ${np} ${ip}.`, `Tôi lấy ${nv} ${iv}.`];
      },
    },
    B4: {
      desc: "Ghép câu gọi món ăn & đồ uống tại nhà hàng.",
      fields: [
        { id: "m", label: "Món chính", options: [
          ["一个宫保鸡丁|yí ge gōngbǎojīdīng|một gà Cung Bảo", "宫保鸡丁 (Gà Cung Bảo)"],
          ["一份糖醋鱼|yí fèn tángcùyú|một cá chua ngọt", "糖醋鱼 (Cá chua ngọt)"],
          ["一个麻婆豆腐|yí ge mápódòufu|một đậu phụ Ma Bà", "麻婆豆腐 (Đậu phụ Ma Bà)"],
        ]},
        { id: "d", label: "Gọi thêm", options: [
          ["一碗米饭|yì wǎn mǐfàn|một chén cơm", "一碗米饭 (Chén cơm)"],
          ["一个酸辣汤|yí ge suānlàtāng|một canh chua cay", "一个酸辣汤 (Canh chua cay)"],
          ["一壶花茶|yì hú huāchá|một ấm trà hoa", "一壶花茶 (Ấm trà hoa)"],
        ]},
      ],
      build(v) {
        const [mz, mp, mv] = v.m.split("|");
        const [dz, dp, dv] = v.d.split("|");
        return [`我要${mz}，再要${dz}。`, `Wǒ yào ${mp}, zài yào ${dp}.`, `Tôi gọi ${mv}, thêm ${dv}.`];
      },
    },
    B5: {
      desc: "Ghép câu giới thiệu nghề nghiệp của người thân.",
      fields: [
        { id: "f", label: "Người thân", options: [
          ["我爸爸|Wǒ bàba|Bố tôi", "我爸爸 (Bố tôi)"],
          ["我妈妈|Wǒ māma|Mẹ tôi", "我妈妈 (Mẹ tôi)"],
          ["我哥哥|Wǒ gēge|Anh trai tôi", "我哥哥 (Anh trai tôi)"],
          ["我姐姐|Wǒ jiějie|Chị gái tôi", "我姐姐 (Chị gái tôi)"],
        ]},
        { id: "j", label: "Nghề nghiệp", options: [
          ["医生|yīshēng|bác sĩ", "医生 (Bác sĩ)"],
          ["老师|lǎoshī|giáo viên", "老师 (Giáo viên)"],
          ["会计|kuàijì|kế toán", "会计 (Kế toán)"],
          ["经理|jīnglǐ|giám đốc", "经理 (Giám đốc)"],
        ]},
      ],
      build(v) {
        const [fz, fp, fv] = v.f.split("|");
        const [jz, jp, jv] = v.j.split("|");
        return [`${fz}是${jz}。`, `${fp} shì ${jp}.`, `${fv} là ${jv}.`];
      },
    },
    B6: {
      desc: "Ghép câu với cấu trúc 'S1 + 给 + S2 + Hành động'.",
      fields: [
        { id: "s1", label: "Người thực hiện", options: [
          ["我|Wǒ|Tôi", "我 (Tôi)"],
          ["妈妈|Māma|Mẹ", "妈妈 (Mẹ)"],
          ["他|Tā|Anh ấy", "他 (Anh ấy)"],
        ]},
        { id: "s2", label: "Người nhận", options: [
          ["妈妈|māma|mẹ", "妈妈 (mẹ)"],
          ["朋友|péngyou|bạn bè", "朋友 (bạn bè)"],
          ["我|wǒ|tôi", "我 (tôi)"],
        ]},
        { id: "act", label: "Hành động", options: [
          ["打电话|dǎ diànhuà|gọi điện thoại", "打电话 (gọi điện)"],
          ["发短信|fā duǎnxìn|gửi tin nhắn", "发短信 (gửi tin nhắn)"],
          ["买东西|mǎi dōngxi|mua đồ", "买东西 (mua đồ)"],
          ["做饭|zuòfàn|nấu cơm", "做饭 (nấu cơm)"],
        ]},
      ],
      build(v) {
        const [s1z, s1p, s1v] = v.s1.split("|");
        const [s2z, s2p, s2v] = v.s2.split("|");
        const [az, ap, av] = v.act.split("|");
        return [`${s1z}给${s2z}${az}。`, `${s1p} gěi ${s2p} ${ap}.`, `${s1v} ${av} cho ${s2v}.`];
      },
    },
    B7: {
      desc: "Ghép câu hỏi đường & chỉ đường: Hỏi địa điểm + Đến mốc giao thông + Rẽ trái/phải.",
      fields: [
        { id: "place", label: "Địa điểm muốn đến", options: [
          ["医院|yīyuàn|bệnh viện", "医院 (Bệnh viện)"],
          ["超市|chāoshì|siêu thị", "超市 (Siêu thị)"],
          ["银行|yínháng|ngân hàng", "银行 (Ngân hàng)"],
          ["书店|shūdiàn|hiệu sách", "书店 (Hiệu sách)"],
          ["奶茶店|nǎichá diàn|tiệm trà sữa", "奶茶店 (Tiệm trà sữa)"],
        ]},
        { id: "landmark", label: "Điểm mốc", options: [
          ["十字路口|shízì lùkǒu|ngã tư", "十字路口 (Ngã tư)"],
          ["丁字路口|dīngzì lùkǒu|ngã ba", "丁字路口 (Ngã ba)"],
          ["红绿灯|hónglǜdēng|đèn giao thông", "红绿灯 (Đèn giao thông)"],
        ]},
        { id: "turn", label: "Hướng rẽ", options: [
          ["左|zuǒ|trái", "往左拐 (Rẽ trái)"],
          ["右|yòu|phải", "往右拐 (Rẽ phải)"],
        ]},
      ],
      build(v) {
        const [pz, pp, pv] = v.place.split("|");
        const [lz, lp, lv] = v.landmark.split("|");
        const [tz, tp, tv] = v.turn.split("|");
        return [
          `去${pz}一直走，到${lz}往${tz}拐就是。`,
          `Qù ${pp} yìzhí zǒu, dào ${lp} wǎng ${tp} guǎi jiù shì.`,
          `Đi ${pv} cứ đi thẳng, đến ${lv} rẽ ${tv} là tới.`
        ];
      },
    },
  };

  function renderBuilder() {
    const cfg = BUILDERS[state.lessonId] || BUILDERS.B1;
    document.getElementById("builder-desc").textContent = cfg.desc;
    const controls = document.getElementById("builder-controls");
    controls.innerHTML = cfg.fields
      .map(
        (f) => `
      <label>
        <span>${f.label}</span>
        <select data-field="${f.id}">
          ${f.options.map(([val, txt]) => `<option value="${val}">${txt}</option>`).join("")}
        </select>
      </label>
    `
      )
      .join("");

    function updateOut() {
      const vals = {};
      controls.querySelectorAll("select").forEach((sel) => {
        vals[sel.dataset.field] = sel.value;
      });
      const [zh, py, vi] = cfg.build(vals);
      document.getElementById("b-hanzi").textContent = zh;
      document.getElementById("b-pinyin").textContent = py;
      document.getElementById("b-meaning").textContent = vi;
    }

    controls.querySelectorAll("select").forEach((sel) => {
      sel.addEventListener("change", updateOut);
    });
    updateOut();
  }

  document.getElementById("b-speak").addEventListener("click", () => {
    speak(document.getElementById("b-hanzi").textContent);
  });

  function renderPatterns() {
    const lesson = currentLesson();
    const list = document.getElementById("patterns-list");
    list.innerHTML = lesson.patterns
      .map(
        (p) => `
      <div class="card">
        <h3>${p.title}</h3>
        <div class="pattern-formula">${p.formula}</div>
        <p class="muted" style="margin:0 0 10px">${p.note}</p>
        ${p.examples
          .map(
            (ex) => `
          <div class="example-row" data-speak="${ex.hanzi}">
            <div>
              <div class="hanzi-sm">${ex.hanzi}</div>
              <div class="pinyin-sm">${ex.pinyin}</div>
              <div class="muted">${ex.meaning}</div>
            </div>
            <span>🔊</span>
          </div>
        `
          )
          .join("")}
      </div>
    `
      )
      .join("");

    list.querySelectorAll("[data-speak]").forEach((row) => {
      row.addEventListener("click", () => speak(row.dataset.speak));
    });
  }

  // --- TAB 5: Dialogue & Quiz ---
  function renderDialogue() {
    const lesson = currentLesson();
    document.getElementById("dialogue-title").textContent = lesson.dialogue.title;
    const container = document.getElementById("dialogue-lines");
    container.innerHTML = lesson.dialogue.lines
      .map(
        (line, idx) => `
      <div class="dialogue-line" data-idx="${idx}">
        <div class="row-between" style="margin-bottom:2px">
          <strong>${line.speaker}</strong>
          <span>🔊</span>
        </div>
        <div class="hanzi-sm">${line.hanzi}</div>
        <div class="pinyin-sm">${line.pinyin}</div>
        <div class="muted">${line.meaning}</div>
      </div>
    `
      )
      .join("");

    container.querySelectorAll(".dialogue-line").forEach((el) => {
      el.addEventListener("click", () => {
        stopDialoguePlayback();
        const line = lesson.dialogue.lines[Number(el.dataset.idx)];
        speak(line.hanzi);
      });
    });
  }

  document.getElementById("dialogue-play-all").addEventListener("click", () => {
    stopDialoguePlayback();
    const token = dialogueToken;
    const lines = currentLesson().dialogue.lines;
    let i = 0;
    function nextLine() {
      if (token !== dialogueToken) return;
      document.querySelectorAll(".dialogue-line").forEach((el) => el.classList.remove("speaking"));
      if (i >= lines.length) return;
      const el = document.querySelector(`.dialogue-line[data-idx="${i}"]`);
      if (el) el.classList.add("speaking");
      speak(lines[i].hanzi, () => {
        if (token !== dialogueToken) return;
        i += 1;
        dialogueTimer = setTimeout(nextLine, 350);
      });
    }
    nextLine();
  });

  function renderQuiz() {
    const quizList = currentLesson().quiz;
    const q = quizList[state.quizIndex];
    state.quizLocked = false;
    document.getElementById("quiz-progress").textContent = `Câu ${state.quizIndex + 1} / ${quizList.length}`;
    document.getElementById("quiz-prompt").textContent = q.prompt;
    document.getElementById("quiz-score").textContent = `Điểm: ${state.quizScore} / ${state.quizAnswered}`;
    document.getElementById("quiz-feedback").textContent = "";
    document.getElementById("quiz-feedback").className = "feedback";
    document.getElementById("quiz-next").classList.add("hidden");

    const optionsEl = document.getElementById("quiz-options");
    optionsEl.innerHTML = q.options
      .map(
        (opt, idx) => `
      <button class="quiz-opt" type="button" data-idx="${idx}">${opt}</button>
    `
      )
      .join("");

    optionsEl.querySelectorAll(".quiz-opt").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (state.quizLocked) return;
        state.quizLocked = true;
        state.quizAnswered += 1;
        const picked = Number(btn.dataset.idx);
        optionsEl.querySelectorAll(".quiz-opt").forEach((b) => (b.disabled = true));

        const fb = document.getElementById("quiz-feedback");
        if (picked === q.answer) {
          state.quizScore += 1;
          btn.classList.add("correct");
          fb.textContent = `✓ Chính xác! ${q.explain}`;
          fb.className = "feedback ok";
        } else {
          btn.classList.add("wrong");
          optionsEl.querySelector(`[data-idx="${q.answer}"]`).classList.add("correct");
          fb.textContent = `✗ Chưa đúng. ${q.explain}`;
          fb.className = "feedback err";
        }

        document.getElementById("quiz-score").textContent = `Điểm: ${state.quizScore} / ${state.quizAnswered}`;
        const nextBtn = document.getElementById("quiz-next");
        nextBtn.textContent =
          state.quizIndex === quizList.length - 1 ? "Làm lại từ đầu ↻" : "Câu tiếp theo →";
        nextBtn.classList.remove("hidden");
      });
    });
  }

  document.getElementById("quiz-audio").addEventListener("click", () => {
    speak(currentLesson().quiz[state.quizIndex].audio);
  });

  document.getElementById("quiz-next").addEventListener("click", () => {
    const quizList = currentLesson().quiz;
    if (state.quizIndex === quizList.length - 1) {
      state.quizIndex = 0;
      state.quizScore = 0;
      state.quizAnswered = 0;
    } else {
      state.quizIndex += 1;
    }
    renderQuiz();
  });

  // --- Init ---
  renderPinyinTab();
  renderActiveLesson();
})();
