(() => {
  'use strict';

  const page = document.getElementById('comment-page');
  if (!page) return;

  const adapter = window.PortalSearchRecommend;
  const statusFilter = page.querySelector('#comment-status-filter');
  const sourceFilter = page.querySelector('#comment-source-filter');
  const riskFilter = page.querySelector('#comment-risk-filter');
  const outcomeFilter = page.querySelector('#comment-outcome-filter');
  const body = page.querySelector('tbody');
  const detail = page.querySelector('.detail-body');
  const message = page.querySelector('#comment-feedback');
  const batchButtons = [...page.querySelectorAll('[data-comment-batch]')];
  const dialog = page.querySelector('#comment-batch-dialog');
  const batchReason = dialog.querySelector('textarea');
  const checked = new Set();
  const statuses = { PENDING: '待审核', APPROVED: '已通过', REJECTED: '已驳回', RETURNED: '退回修改' };
  const decisions = { APPROVE: '通过', REJECT: '驳回', HIDE: '取消展示' };

  let allRows = [];
  let selectedId = '';
  let draftKey = '';
  let pendingBatch;
  let busy = false;
  let generation = 0;

  function escape(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);
  }

  function displayTime(value) {
    if (!value) return '';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleString('zh-CN', { hour12: false });
  }

  function aiLabel(row) {
    return { REJECT: 'AI直接驳回', PASS: '建议通过', REVIEW: '需要人工复核' }[row.review?.outcome] || '需要人工复核';
  }

  function visibleRows() {
    return allRows.filter(row =>
      (!statusFilter.value || row.status === statusFilter.value) &&
      (!sourceFilter.value || row.source === sourceFilter.value) &&
      (!outcomeFilter.value || row.review?.outcome === outcomeFilter.value) &&
      (!riskFilter.value || row.review?.evidence?.some(item => item.category === riskFilter.value))
    );
  }

  function updateOptions(select, values) {
    const prior = select.value;
    const options = [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh-CN'));
    select.length = 1;
    for (const text of options) select.add(new Option(text, text));
    select.value = options.includes(prior) ? prior : '';
  }

  function detailRow(label, value) {
    return value ? '<div class="info-row"><span>' + escape(label) + '</span><strong>' + escape(value) + '</strong></div>' : '';
  }

  function showDetail(row) {
    const nextKey = row ? row.commentId + ':' + row.version : '';
    const draft = nextKey === draftKey ? (detail.querySelector('textarea')?.value || '') : '';
    draftKey = nextKey;
    if (!row) {
      detail.innerHTML = '<p>请选择评论查看审核详情。</p>';
      return;
    }

    const review = row.review;
    const evidence = (review?.evidence || []).map(item =>
      '<li><strong>' + escape(item.field) + ' · ' + escape(item.category) + '</strong>' +
      (item.quote ? '<p>“' + escape(item.quote) + '”</p>' : '') +
      '<p>' + escape(item.reason) + '</p></li>'
    ).join('');
    const history = (row.history || []).map(entry =>
      '<li><strong>' + escape(entry.actor) + ' · ' + escape(entry.action) + '</strong>' +
      '<p>' + escape(displayTime(entry.time)) + '</p>' +
      (entry.reason ? '<p>' + escape(entry.reason) + '</p>' : '') + '</li>'
    ).join('');
    const actions = { PENDING: ['REJECT', 'APPROVE'], APPROVED: ['HIDE'], REJECTED: ['APPROVE'] }[row.status] || [];

    detail.innerHTML =
      detailRow('来源', row.source) + detailRow('关联对象', row.title || row.paperId) +
      detailRow('发布用户', row.authorName || row.authorUserId) + detailRow('提交时间', displayTime(row.createdAt)) +
      '<div class="review-text">' + escape(row.text) + '</div>' +
      detailRow('审核状态', statuses[row.status]) +
      detailRow('AI初审结果', aiLabel(row)) + detailRow('初审时间', displayTime(review?.time)) +
      (evidence ? '<div><strong>判断依据</strong><ul class="review-evidence">' + evidence + '</ul></div>' : '') +
      detailRow('待核实事项', review?.check) +
      (history ? '<div><strong>处理记录</strong><ul class="review-evidence">' + history + '</ul></div>' : '') +
      (actions.length ? '<div class="field full"><label for="comment-decision-reason">人工审核意见</label>' +
        '<textarea id="comment-decision-reason" placeholder="请填写处理依据">' + escape(draft) + '</textarea></div>' +
        '<div class="audit-actions">' + actions.map(action => '<button type="button" class="' +
          (action === 'APPROVE' ? 'primary' : 'danger') + '" data-sr-decision="' + action + '"' + (busy ? ' disabled' : '') + '>' +
          (row.status === 'REJECTED' ? '改判通过' : decisions[action]) + '</button>').join('') + '</div>' : '');
  }

  function toggleBatch() {
    for (const button of batchButtons) button.disabled = busy || !checked.size;
  }

  function render() {
    const rows = visibleRows();
    const pendingIds = new Set(rows.filter(row => row.status === 'PENDING').map(row => row.commentId));
    for (const id of checked) if (!pendingIds.has(id)) checked.delete(id);
    const selected = rows.find(row => row.commentId === selectedId) || rows[0];
    selectedId = selected?.commentId || '';
    body.innerHTML = rows.map(row => {
      const id = escape(row.commentId);
      const check = row.status === 'PENDING' ?
        '<input type="checkbox" aria-label="勾选待审评论" data-sr-comment-select="' + id + '"' + (checked.has(row.commentId) ? ' checked' : '') + '>' : '';
      return '<tr aria-current="' + (row.commentId === selectedId) + '"><td>' + check + ' ' + escape(row.text) +
        '<div class="small">' + escape(row.authorName || row.authorUserId) + '</div></td><td>' + escape(row.source) +
        '</td><td>' + escape(aiLabel(row)) + '</td><td>' + escape(statuses[row.status]) +
        '</td><td><div class="row-actions"><button type="button" data-sr-comment-view="' + id + '">查看</button></div></td></tr>';
    }).join('') || '<tr><td colspan="5">暂无符合条件的评论</td></tr>';
    showDetail(selected);
    toggleBatch();
  }

  async function refresh() {
    const version = ++generation;
    try {
      const result = await adapter.getAdminComments();
      if (version !== generation) return;
      allRows = result.items;
      updateOptions(sourceFilter, allRows.map(row => row.source));
      updateOptions(riskFilter, allRows.flatMap(row => (row.review?.evidence || []).map(item => item.category)));
      render();
    } catch {
      if (version === generation) message.textContent = '评论队列加载失败，请刷新页面重试。';
    }
  }

  async function applyDecision(rows, decision, reason) {
    if (busy) return;
    if ((decision !== 'APPROVE' || rows.some(row => row.status === 'REJECTED')) && !reason.trim()) {
      message.textContent = '请填写' + (decision === 'APPROVE' ? '改判通过' : decisions[decision]) + '的依据。';
      detail.querySelector('textarea')?.focus();
      return;
    }
    busy = true;
    render();
    let completed = 0;
    try {
      for (const row of rows) {
        await adapter.decideComment({
          commentId: row.commentId, version: row.version, decision, reason: reason.trim(),
          clientMutationId: ['admin-review', row.commentId, row.version, decision, Date.now()].join('-')
        });
        checked.delete(row.commentId);
        completed++;
      }
      message.textContent = '已处理 ' + completed + ' 条评论，人工结论为“' + decisions[decision] + '”。';
    } catch (error) {
      message.textContent = (completed ? '已处理 ' + completed + ' 条。' : '') + error.message;
    } finally {
      busy = false;
      await refresh();
    }
  }

  page.addEventListener('change', event => {
    if (event.target.matches('.filter-grid select')) {
      checked.clear();
      render();
    } else if (event.target.dataset.srCommentSelect) {
      const id = event.target.dataset.srCommentSelect;
      if (event.target.checked) checked.add(id);
      else checked.delete(id);
      toggleBatch();
    }
  });

  page.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || busy) return;
    if (button.dataset.srCommentView) {
      selectedId = button.dataset.srCommentView;
      render();
    } else if (button.dataset.srDecision) {
      const row = allRows.find(item => item.commentId === selectedId);
      if (row) void applyDecision([row], button.dataset.srDecision, detail.querySelector('textarea').value);
    } else if (button.dataset.commentBatch && checked.size) {
      const decision = button.dataset.commentBatch;
      pendingBatch = { decision, rows: visibleRows().filter(row => checked.has(row.commentId)) };
      batchReason.value = '';
      batchReason.required = decision === 'REJECT';
      dialog.querySelector('#comment-batch-label').textContent = '批量' + decisions[decision] + '意见';
      dialog.querySelector('#comment-batch-hint').textContent = '将对选中的评论执行本次审核操作。';
      dialog.showModal();
    } else if (button.hasAttribute('data-close-batch')) {
      dialog.close();
    }
  });

  dialog.querySelector('form').addEventListener('submit', event => {
    event.preventDefault();
    if (!pendingBatch) return;
    const { rows, decision } = pendingBatch;
    const reason = batchReason.value.trim();
    if (batchReason.required && !reason) {
      batchReason.setCustomValidity('请填写批量驳回的依据。');
      batchReason.reportValidity();
      return;
    }
    dialog.close();
    void applyDecision(rows, decision, reason);
  });
  batchReason.addEventListener('input', () => batchReason.setCustomValidity(''));
  dialog.addEventListener('close', () => {
    pendingBatch = undefined;
    batchReason.setCustomValidity('');
  });

  if (!adapter) {
    message.textContent = '评论队列加载失败，请刷新页面重试。';
    return;
  }
  adapter.subscribe(refresh);
  void refresh();
})();
