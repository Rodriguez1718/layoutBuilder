export const palette: string[] = [
  '#6366F1','#8B5CF6','#EC4899','#EF4444','#F59E0B',
  '#10B981','#14B8A6','#06B6D4','#3B82F6','#F97316',
  '#A78BFA','#34D399','#FBBF24','#F87171','#60A5FA'
];

let colorIdx = 0;
let dragged: HTMLElement | null = null;
let previewCount = 1;
let activePreviewId = '1';
let groups: string[] = [];
let deleteCallback: (() => void) | null = null;
let createGroupCallback: ((name: string) => void) | null = null;

// Load groups from localStorage
const storedGroups = localStorage.getItem('previewGroups');
if (storedGroups) {
  try {
    groups = JSON.parse(storedGroups);
  } catch (e) {
    console.error('Failed to load groups', e);
  }
}

// ─── Toast notifications ───────────────────────────────────────────
export function showToast(message: string, type: 'success' | 'info' | 'error' = 'success'): void {
  const container = document.getElementById('toastContainer');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  
  const icon = type === 'success' 
    ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" width="18" height="18"><polyline points="20 6 9 17 4 12"/></svg>'
    : type === 'error'
    ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" width="18" height="18"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>'
    : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" width="18" height="18"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>';
  
  toast.innerHTML = `
    ${icon}
    <span>${message}</span>
  `;
  
  container.appendChild(toast);
  
  // Trigger animation
  setTimeout(() => toast.classList.add('show'), 10);
  
  // Auto remove after 3s
  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// ─── Delete confirmation ───────────────────────────────────────────
export function showDeleteConfirmation(message: string, onConfirm: () => void): void {
  const modal = document.getElementById('deleteModal');
  const messageEl = document.getElementById('deleteModalMessage');
  
  if (!modal || !messageEl) return;
  
  messageEl.textContent = message;
  deleteCallback = onConfirm;
  modal.classList.add('open');
}

export function hideDeleteConfirmation(): void {
  const modal = document.getElementById('deleteModal');
  if (modal) modal.classList.remove('open');
  deleteCallback = null;
}

// ─── Create group modal ────────────────────────────────────────────
export function showCreateGroupModal(onConfirm: (name: string) => void): void {
  const modal = document.getElementById('createGroupModal');
  const input = document.getElementById('groupNameInput') as HTMLInputElement;
  
  if (!modal || !input) return;
  
  input.value = '';
  createGroupCallback = onConfirm;
  modal.classList.add('open');
  
  // Focus input after modal opens
  setTimeout(() => input.focus(), 100);
}

export function hideCreateGroupModal(): void {
  const modal = document.getElementById('createGroupModal');
  if (modal) modal.classList.remove('open');
  createGroupCallback = null;
}

// ─── Helpers ───────────────────────────────────────────────────────
export function getContrastColor(hexColor: string): string {
  const r = parseInt(hexColor.slice(1, 3), 16);
  const g = parseInt(hexColor.slice(3, 5), 16);
  const b = parseInt(hexColor.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.5 ? '#000000' : '#FFFFFF';
}

export function nextColor(): string {
  return palette[colorIdx++ % palette.length];
}

// ─── Empty state ───────────────────────────────────────────────────
export function checkEmpty(previewContent: HTMLElement): void {
  const emptyState = previewContent.querySelector('.empty-state');
  if (!emptyState) return;
  const hasSections = previewContent.querySelectorAll('.section').length > 0;
  (emptyState as HTMLElement).style.display = hasSections ? 'none' : '';
}

export function getActivePreview(): HTMLElement | null {
  return document.querySelector(`.preview[data-preview-id="${activePreviewId}"] .preview-content`);
}

// ─── Init section (attach all handlers) ───────────────────────────
export function initSection(sec: HTMLElement): void {
  const label = sec.querySelector<HTMLElement>('.section-label')!;
  const controls = sec.querySelector<HTMLElement>('.section-controls')!;
  const colorBtn = sec.querySelector<HTMLButtonElement>('.js-color')!;
  const copyBtn = sec.querySelector<HTMLButtonElement>('.js-copy')!;
  const delBtn = sec.querySelector<HTMLButtonElement>('.js-delete')!;
  
  // Get color picker from body
  const pickerId = sec.dataset.pickerId!;
  const cp = document.getElementById(pickerId) as HTMLElement;;

  // Show controls on hover
  sec.addEventListener('mouseenter', () => {
    controls.style.opacity = '1';
  });
  sec.addEventListener('mouseleave', () => {
    controls.style.opacity = '0';
  });

  // Resize handles
  let isResizing = false;
  let startY = 0;
  let startHeight = 0;
  let resizeEdge: 'top' | 'bottom' | null = null;

  sec.addEventListener('mousemove', (e: MouseEvent) => {
    if (isResizing) return;
    const rect = sec.getBoundingClientRect();
    const y = e.clientY - rect.top;
    const threshold = 8;
    
    if (y < threshold) {
      sec.style.cursor = 'ns-resize';
      resizeEdge = 'top';
    } else if (y > rect.height - threshold) {
      sec.style.cursor = 'ns-resize';
      resizeEdge = 'bottom';
    } else {
      sec.style.cursor = sec.draggable ? 'grab' : 'default';
      resizeEdge = null;
    }
  });

  sec.addEventListener('mousedown', (e: MouseEvent) => {
    if (!resizeEdge || e.target !== sec) return;
    isResizing = true;
    startY = e.clientY;
    startHeight = sec.offsetHeight;
    sec.style.userSelect = 'none';
    e.preventDefault();
  });

  document.addEventListener('mousemove', (e: MouseEvent) => {
    if (!isResizing) return;
    const delta = e.clientY - startY;
    
    if (resizeEdge === 'bottom') {
      sec.style.minHeight = Math.max(80, startHeight + delta) + 'px';
    } else if (resizeEdge === 'top') {
      sec.style.minHeight = Math.max(80, startHeight - delta) + 'px';
    }
  });

  document.addEventListener('mouseup', () => {
    if (isResizing) {
      isResizing = false;
      sec.style.userSelect = 'none';
    }
  });

  // Build color swatches
  palette.forEach(col => {
    const sw = document.createElement('div');
    sw.className = 'swatch';
    sw.style.background = col;
    sw.style.width = '26px';
    sw.style.height = '26px';
    sw.style.borderRadius = '5px';
    sw.style.border = '1.5px solid transparent';
    sw.style.cursor = 'pointer';
    sw.style.transition = 'transform 150ms, border-color 150ms';
    sw.addEventListener('mouseenter', () => {
      sw.style.transform = 'scale(1.15)';
      sw.style.borderColor = 'rgba(99,102,241,0.5)';
    });
    sw.addEventListener('mouseleave', () => {
      sw.style.transform = 'scale(1)';
      sw.style.borderColor = 'transparent';
    });
    sw.addEventListener('click', (e: MouseEvent) => {
      e.stopPropagation();
      sec.style.background = col;
      label.style.color = getContrastColor(col);
      cp.classList.remove('open');
      cp.style.display = 'none';
    });
    cp.appendChild(sw);
  });

  // Style color picker container
  cp.style.position = 'fixed';
  cp.style.background = '#fff';
  cp.style.border = '0.5px solid rgba(0,0,0,0.1)';
  cp.style.borderRadius = '10px';
  cp.style.padding = '10px';
  cp.style.gap = '6px';
  cp.style.gridTemplateColumns = 'repeat(5, 1fr)';
  cp.style.boxShadow = '0 6px 24px rgba(0,0,0,0.13)';
  cp.style.zIndex = '1000';
  cp.style.display = 'none';

  // Label editable
  label.addEventListener('click', (e: MouseEvent) => {
    e.stopPropagation();
    label.focus();
  });
  label.addEventListener('mousedown', (e: MouseEvent) => e.stopPropagation());
  label.addEventListener('focus', () => { sec.draggable = false; });
  label.addEventListener('blur', () => { sec.draggable = true; });
  label.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key === 'Enter') { e.preventDefault(); label.blur(); }
  });

  // Color picker toggle with smart positioning
  colorBtn.addEventListener('click', (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    
    document.querySelectorAll<HTMLElement>('.js-color-picker').forEach(p => {
      if (p !== cp) { 
        p.classList.remove('open'); 
        p.style.display = 'none'; 
      }
    });
    
    const isOpen = cp.classList.contains('open');
    if (isOpen) { 
      cp.classList.remove('open'); 
      cp.style.display = 'none';
    } else { 
      cp.classList.add('open'); 
      cp.style.display = 'grid';
      
      // Smart positioning
      const btnRect = colorBtn.getBoundingClientRect();
      const pickerWidth = 160;
      const pickerHeight = 120;
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;
      
      // Default: right of button
      let left = btnRect.right + 8;
      let top = btnRect.top;
      
      // If overflows right, show on left
      if (left + pickerWidth > viewportWidth) {
        left = btnRect.left - pickerWidth - 8;
      }
      
      // If overflows bottom, align to bottom
      if (top + pickerHeight > viewportHeight) {
        top = viewportHeight - pickerHeight - 8;
      }
      
      // If overflows top, align to top
      if (top < 8) {
        top = 8;
      }
      
      cp.style.left = left + 'px';
      cp.style.top = top + 'px';
    }
  });

  // Copy
  copyBtn.addEventListener('click', (e: MouseEvent) => {
    e.stopPropagation();
    const labelText = label.textContent || '';
    const bgColor = sec.style.background;
    const height = sec.style.minHeight;
    
    // Store in clipboard data
    const sectionData = { labelText, bgColor, height };
    localStorage.setItem('copiedSection', JSON.stringify(sectionData));
    
    // Visual feedback
    copyBtn.style.background = 'rgba(16,185,129,0.3)';
    setTimeout(() => {
      copyBtn.style.background = 'transparent';
    }, 200);
  });

  // Delete
  delBtn.addEventListener('click', (e: MouseEvent) => {
    e.stopPropagation();
    sec.remove();
    // Remove associated color picker
    if (cp) cp.remove();
    const previewContent = sec.closest('.preview-content') as HTMLElement;
    if (previewContent) checkEmpty(previewContent);
    saveAllPreviews();
  });

  // Drag & drop
  sec.addEventListener('dragstart', (e: DragEvent) => {
    dragged = sec;
    sec.classList.add('dragging');
    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
  });
  sec.addEventListener('dragend', () => {
    sec.classList.remove('dragging');
    document.querySelectorAll('.section').forEach(s => {
      s.classList.remove('drag-over');
    });
  });
  sec.addEventListener('dragover', (e: DragEvent) => {
    e.preventDefault();
    if (!dragged || dragged === sec) return;
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    
    // Clear all drag-over states
    document.querySelectorAll('.section').forEach(s => {
      s.classList.remove('drag-over');
    });
    
    // Add drag-over to current section
    sec.classList.add('drag-over');
  });
  sec.addEventListener('dragleave', () => {
    sec.classList.remove('drag-over');
  });
  sec.addEventListener('drop', (e: DragEvent) => {
    e.stopPropagation();
    sec.classList.remove('drag-over');
    if (!dragged || dragged === sec) return;
    
    // Determine drop position based on mouse Y position
    const rect = sec.getBoundingClientRect();
    const midpoint = rect.top + rect.height / 2;
    const isTop = e.clientY < midpoint;
    
    if (isTop) {
      sec.before(dragged);
    } else {
      sec.after(dragged);
    }
    
    saveAllPreviews();
    showToast('Section reordered', 'info');
  });
}

// ─── Create section DOM ───────────────────────────────────────────
export function createSectionElement(labelText: string, color: string): HTMLElement {
  const sec = document.createElement('div');
  sec.className = 'section';
  sec.draggable = true;
  sec.style.background = color;
  sec.style.position = 'relative';
  sec.style.minHeight = '130px';
  sec.style.padding = '24px';
  sec.style.display = 'flex';
  sec.style.alignItems = 'center';
  sec.style.justifyContent = 'center';
  sec.style.cursor = 'grab';
  sec.style.borderBottom = '1px solid rgba(0,0,0,0.07)';
  sec.style.userSelect = 'none';
  sec.style.overflow = 'visible';

  const labelColor = getContrastColor(color);

  sec.innerHTML = `
    <div class="section-label" contenteditable="true" spellcheck="false" style="color: ${labelColor};">${labelText}</div>
    <div class="section-controls" style="position: absolute; right: 24px; top: 50%; transform: translateY(-50%); display: flex; flex-direction: column; gap: 10px; opacity: 0; transition: opacity 200ms;">
      <div class="color-picker-wrap" style="position: relative;">
        <button class="section-btn js-color" title="Change color" style="width: 30px; height: 30px; background: transparent; backdrop-filter: blur(6px); color: #fff; border: 1.5px solid rgba(255,255,255,0.4); border-radius: 6px; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: background 150ms, transform 100ms, border-color 150ms;">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="14" height="14">
            <circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/>
            <circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/>
            <circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/>
            <circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/>
            <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 011.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/>
          </svg>
        </button>
      </div>
      <button class="section-btn js-copy" title="Copy section" style="width: 30px; height: 30px; background: transparent; backdrop-filter: blur(6px); color: #fff; border: 1.5px solid rgba(255,255,255,0.4); border-radius: 6px; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: background 150ms, transform 100ms, border-color 150ms;">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="14" height="14">
          <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
        </svg>
      </button>
      <button class="section-btn js-delete" title="Delete section" style="width: 30px; height: 30px; background: transparent; backdrop-filter: blur(6px); color: #fff; border: 1.5px solid rgba(255,255,255,0.4); border-radius: 6px; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: background 150ms, transform 100ms, border-color 150ms;">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" width="14" height="14">
          <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
        </svg>
      </button>
    </div>
  `;

  // Create color picker attached to body
  const pickerId = 'picker-' + Date.now();
  sec.dataset.pickerId = pickerId;
  
  const cp = document.createElement('div');
  cp.className = 'js-color-picker color-picker';
  cp.id = pickerId;
  document.body.appendChild(cp);

  initSection(sec);
  return sec;
}

// ─── Add section ───────────────────────────────────────────────────
export function addSection(labelText: string): void {
  const previewContent = getActivePreview();
  if (!previewContent) return;

  const emptyState = previewContent.querySelector('.empty-state');
  if (emptyState) (emptyState as HTMLElement).style.display = 'none';

  const sec = createSectionElement(labelText, nextColor());
  previewContent.appendChild(sec);
  saveAllPreviews();
  showToast(`Section "${labelText}" added`);
}

// ─── Paste section ─────────────────────────────────────────────────
export function pasteSection(): void {
  const copiedData = localStorage.getItem('copiedSection');
  if (!copiedData) return;
  
  try {
    const { labelText, bgColor, height } = JSON.parse(copiedData);
    const previewContent = getActivePreview();
    if (!previewContent) return;

    const emptyState = previewContent.querySelector('.empty-state');
    if (emptyState) (emptyState as HTMLElement).style.display = 'none';

    const sec = createSectionElement(labelText, bgColor);
    if (height) sec.style.minHeight = height;
    previewContent.appendChild(sec);
    saveAllPreviews();
  } catch (e) {
    console.error('Failed to paste section', e);
  }
}

// ─── Add preview ───────────────────────────────────────────────────
export function addPreview(): void {
  previewCount++;
  const container = document.getElementById('previewsContainer');
  if (!container) return;

  const preview = document.createElement('div');
  preview.className = 'preview';
  preview.dataset.previewId = String(previewCount);
  preview.style.minHeight = '360px';
  preview.style.width = '400px';
  preview.style.resize = 'both';

  preview.innerHTML = `
    <div class="preview-header">
      <input type="text" class="preview-title" value="Preview ${previewCount}" data-preview-id="${previewCount}" />
      <div class="preview-actions">
        <select class="preview-group-select" data-preview-id="${previewCount}">
          <option value="">No Group</option>
          ${groups.map(g => `<option value="${g}">${g}</option>`).join('')}
        </select>
        <button class="preview-merge" data-preview-id="${previewCount}" title="Merge selected sections">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="14" height="14">
            <rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>
          </svg>
        </button>
        <button class="preview-delete" data-preview-id="${previewCount}" title="Delete preview">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" width="14" height="14">
            <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      </div>
    </div>
    <div class="preview-content">
      <div class="empty-state">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
          <rect x="3" y="3" width="18" height="18" rx="2"/>
          <line x1="9" y1="9" x2="15" y2="9"/><line x1="9" y1="15" x2="15" y2="15"/>
        </svg>
        <p>No sections yet. Add your first section to get started!</p>
      </div>
    </div>
  `;

  container.appendChild(preview);
  activePreviewId = String(previewCount);

  attachPreviewHandlers(preview);
  updateActivePreview();
  saveAllPreviews();
  showToast(`Preview ${previewCount} created`);
}

// ─── Save/Load previews ────────────────────────────────────────────
export function saveAllPreviews(): void {
  const previews = Array.from(document.querySelectorAll('.preview')).map(preview => {
    const el = preview as HTMLElement;
    const previewId = el.dataset.previewId;
    const nameInput = el.querySelector('.preview-title') as HTMLInputElement;
    const groupSelect = el.querySelector('.preview-group-select') as HTMLSelectElement;
    const name = nameInput?.value || `Preview ${previewId}`;
    const group = groupSelect?.value || '';
    const width = el.style.width || '400px';
    const height = el.style.minHeight || '360px';
    
    const sections = Array.from(el.querySelectorAll('.section')).map(sec => {
      const section = sec as HTMLElement;
      const label = section.querySelector('.section-label')?.textContent || '';
      const bg = section.style.background;
      const minHeight = section.style.minHeight;
      return { label, bg, minHeight };
    });
    
    return { previewId, name, group, width, height, sections };
  });
  
  localStorage.setItem('allPreviews', JSON.stringify(previews));
}

export function loadAllPreviews(): void {
  const saved = localStorage.getItem('allPreviews');
  if (!saved) return;
  
  try {
    const previews = JSON.parse(saved);
    const container = document.getElementById('previewsContainer');
    if (!container) return;
    
    // Clear existing previews
    container.innerHTML = '';
    
    previews.forEach((data: any, index: number) => {
      const preview = document.createElement('div');
      preview.className = 'preview';
      preview.dataset.previewId = data.previewId || String(index + 1);
      preview.style.minHeight = data.height || '360px';
      preview.style.width = data.width || '400px';
      preview.style.resize = 'both';
      
      if (index === 0) preview.classList.add('active');
      
      preview.innerHTML = `
        <div class="preview-header">
          <input type="text" class="preview-title" value="${data.name}" data-preview-id="${data.previewId}" />
          <div class="preview-actions">
            <select class="preview-group-select" data-preview-id="${data.previewId}">
              <option value="">No Group</option>
              ${groups.map(g => `<option value="${g}" ${g === data.group ? 'selected' : ''}>${g}</option>`).join('')}
            </select>
            <button class="preview-merge" data-preview-id="${data.previewId}" title="Merge selected sections">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="14" height="14">
                <rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>
              </svg>
            </button>
            <button class="preview-delete" data-preview-id="${data.previewId}" title="Delete preview">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" width="14" height="14">
                <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
              </svg>
            </button>
          </div>
        </div>
        <div class="preview-content">
          <div class="empty-state" style="display: ${data.sections.length > 0 ? 'none' : ''}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="3" width="18" height="18" rx="2"/>
              <line x1="9" y1="9" x2="15" y2="9"/><line x1="9" y1="15" x2="15" y2="15"/>
            </svg>
            <p>No sections yet. Add your first section to get started!</p>
          </div>
        </div>
      `;
      
      container.appendChild(preview);
      attachPreviewHandlers(preview);
      
      // Add sections
      const previewContent = preview.querySelector('.preview-content');
      if (previewContent) {
        data.sections.forEach((secData: any) => {
          const sec = createSectionElement(secData.label, secData.bg);
          if (secData.minHeight) sec.style.minHeight = secData.minHeight;
          previewContent.appendChild(sec);
        });
      }
      
      previewCount = Math.max(previewCount, parseInt(data.previewId) || 0);
    });
    
    activePreviewId = previews[0]?.previewId || '1';
  } catch (e) {
    console.error('Failed to load previews', e);
  }
}
export function attachPreviewHandlers(preview: HTMLElement): void {
  const previewId = preview.dataset.previewId!;
  
  // Delete button
  const delBtn = preview.querySelector('.preview-delete');
  delBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    const nameInput = preview.querySelector('.preview-title') as HTMLInputElement;
    const previewName = nameInput?.value || 'this preview';
    
    showDeleteConfirmation(
      `Are you sure you want to delete "${previewName}"? This action cannot be undone.`,
      () => {
        preview.remove();
        const remaining = document.querySelectorAll('.preview');
        if (remaining.length > 0) {
          activePreviewId = (remaining[0] as HTMLElement).dataset.previewId || '1';
          updateActivePreview();
        }
        renderGroups();
        saveAllPreviews();
        hideDeleteConfirmation();
        showToast(`Preview "${previewName}" deleted`, 'info');
      }
    );
  });

  // Merge button
  const mergeBtn = preview.querySelector('.preview-merge');
  mergeBtn?.addEventListener('click', () => {
    toggleMergeMode(preview);
  });

  // Click to set active
  preview.addEventListener('click', () => {
    activePreviewId = preview.dataset.previewId || '1';
    updateActivePreview();
  });

  // Group select change
  const groupSelect = preview.querySelector('.preview-group-select');
  groupSelect?.addEventListener('change', (e) => {
    const select = e.target as HTMLSelectElement;
    const groupName = select.value;
    const nameInput = preview.querySelector('.preview-title') as HTMLInputElement;
    const previewName = nameInput?.value || 'Preview';
    
    if (groupName) {
      showToast(`"${previewName}" moved to group "${groupName}"`);
    } else {
      showToast(`"${previewName}" removed from group`, 'info');
    }
    
    renderGroups();
    saveAllPreviews();
  });
  
  // Save on title change
  const titleInput = preview.querySelector('.preview-title');
  titleInput?.addEventListener('input', () => {
    saveAllPreviews();
  });
}

// ─── Merge sections ────────────────────────────────────────────────
function attachMergeClickHandlers(previewContent: Element, previewHeader: Element, preview: HTMLElement): void {
  const allSections = previewContent.querySelectorAll('.section');
  allSections.forEach(sec => {
    const section = sec as HTMLElement;
    section.style.cursor = 'pointer';
    section.classList.remove('selected-for-merge');
    
    // Remove old listeners by cloning
    const newSection = section.cloneNode(true) as HTMLElement;
    section.parentNode?.replaceChild(newSection, section);
    
    // Re-initialize section for drag/drop/edit
    initSection(newSection);
    
    // Override cursor for merge mode
    newSection.style.cursor = 'pointer';
    
    const clickHandler = (e: MouseEvent) => {
      e.stopPropagation();
      newSection.classList.toggle('selected-for-merge');
      
      // Check if we have 2+ selected sections
      const selected = Array.from(previewContent.querySelectorAll('.section.selected-for-merge'));
      if (selected.length >= 2) {
        // Merge them
        mergeSections(selected as HTMLElement[], previewContent as HTMLElement);
        
        // Re-attach handlers after merge
        setTimeout(() => {
          if (preview.classList.contains('merge-mode')) {
            attachMergeClickHandlers(previewContent, previewHeader, preview);
          }
        }, 10);
      }
    };
    
    newSection.addEventListener('click', clickHandler);
  });
}

export function toggleMergeMode(preview: HTMLElement): void {
  const previewContent = preview.querySelector('.preview-content');
  const previewHeader = preview.querySelector('.preview-header');
  if (!previewContent || !previewHeader) return;

  const isInMergeMode = preview.classList.contains('merge-mode');
  const mergeBtn = preview.querySelector('.preview-merge') as HTMLElement;
  
  if (isInMergeMode) {
    // Exit merge mode
    preview.classList.remove('merge-mode');
    
    // Remove active state from button
    if (mergeBtn) {
      mergeBtn.classList.remove('active');
    }
    
    // Remove merge mode tag
    const tag = previewHeader.querySelector('.merge-mode-tag');
    if (tag) tag.remove();
    
    // Reset all sections - clone to remove listeners and re-init
    previewContent.querySelectorAll('.section').forEach(s => {
      const section = s as HTMLElement;
      section.classList.remove('selected-for-merge');
      const newSection = section.cloneNode(true) as HTMLElement;
      section.parentNode?.replaceChild(newSection, section);
      initSection(newSection);
    });
  } else {
    // Enter merge mode
    preview.classList.add('merge-mode');
    
    // Add active state to button
    if (mergeBtn) {
      mergeBtn.classList.add('active');
    }
    
    // Add merge mode tag
    const tag = document.createElement('div');
    tag.className = 'merge-mode-tag';
    tag.textContent = 'Merge Mode';
    previewHeader.appendChild(tag);
    
    // Attach merge click handlers
    attachMergeClickHandlers(previewContent, previewHeader, preview);
  }
}

export function mergeSections(sections: HTMLElement[], container: HTMLElement): void {
  if (sections.length < 2) return;
  
  // Create merged row container
  const row = document.createElement('div');
  row.className = 'section-row';
  row.style.display = 'flex';
  row.style.gap = '0';
  row.style.position = 'relative';
  row.style.borderBottom = '1px solid rgba(0,0,0,0.07)';
  
  // Insert row before first selected section
  sections[0].before(row);
  
  // Move sections into row
  sections.forEach(sec => {
    sec.classList.remove('selected-for-merge');
    sec.style.flex = '1';
    sec.style.borderBottom = 'none';
    sec.style.borderRight = '1px solid rgba(0,0,0,0.07)';
    row.appendChild(sec);
  });
  
  // Remove border from last section in row
  const lastInRow = row.lastElementChild as HTMLElement;
  if (lastInRow) lastInRow.style.borderRight = 'none';
  
  // Add unmerge button
  const unmergeBtn = document.createElement('button');
  unmergeBtn.className = 'unmerge-btn';
  unmergeBtn.title = 'Unmerge sections';
  unmergeBtn.innerHTML = `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="14" height="14">
      <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/>
    </svg>
  `;
  unmergeBtn.style.position = 'absolute';
  unmergeBtn.style.top = '12px';
  unmergeBtn.style.right = '12px';
  unmergeBtn.style.width = '32px';
  unmergeBtn.style.height = '32px';
  unmergeBtn.style.background = 'rgba(255,255,255,0.9)';
  unmergeBtn.style.backdropFilter = 'blur(6px)';
  unmergeBtn.style.border = '1.5px solid rgba(99,102,241,0.4)';
  unmergeBtn.style.borderRadius = '6px';
  unmergeBtn.style.cursor = 'pointer';
  unmergeBtn.style.display = 'flex';
  unmergeBtn.style.alignItems = 'center';
  unmergeBtn.style.justifyContent = 'center';
  unmergeBtn.style.color = '#6366F1';
  unmergeBtn.style.transition = 'all 150ms';
  unmergeBtn.style.zIndex = '10';
  unmergeBtn.style.opacity = '0';
  
  row.appendChild(unmergeBtn);
  
  // Show unmerge button on hover
  row.addEventListener('mouseenter', () => {
    unmergeBtn.style.opacity = '1';
  });
  row.addEventListener('mouseleave', () => {
    unmergeBtn.style.opacity = '0';
  });
  
  unmergeBtn.addEventListener('click', (e: MouseEvent) => {
    e.stopPropagation();
    unmergeSections(row, container);
    showToast('Sections unmerged', 'info');
  });
  
  saveAllPreviews();
  showToast(`${sections.length} sections merged`);
}

export function unmergeSections(row: HTMLElement, container: HTMLElement): void {
  const sections = Array.from(row.querySelectorAll('.section')) as HTMLElement[];
  
  // Insert sections back into main container
  sections.forEach(sec => {
    sec.style.flex = '';
    sec.style.borderRight = '';
    sec.style.borderBottom = '1px solid rgba(0,0,0,0.07)';
    row.after(sec);
  });
  
  // Remove row container
  row.remove();
  
  saveAllPreviews();
}

// ─── Update active preview visual ──────────────────────────────────
export function updateActivePreview(): void {
  document.querySelectorAll('.preview').forEach(p => {
    p.classList.remove('active');
  });
  const active = document.querySelector(`.preview[data-preview-id="${activePreviewId}"]`);
  if (active) active.classList.add('active');
}

// ─── Add group ─────────────────────────────────────────────────────
export function addGroup(): void {
  showCreateGroupModal((name) => {
    const trimmed = name.trim();
    if (!trimmed) {
      showToast('Group name cannot be empty', 'error');
      return;
    }
    if (groups.includes(trimmed)) {
      showToast('Group already exists', 'error');
      return;
    }
    groups.push(trimmed);
    localStorage.setItem('previewGroups', JSON.stringify(groups));
    updateGroupSelects();
    renderGroups();
    showToast(`Group "${trimmed}" created`);
    hideCreateGroupModal();
  });
}

// ─── Render groups ─────────────────────────────────────────────────
export function renderGroups(): void {
  const container = document.getElementById('groupsList');
  if (!container) return;

  container.innerHTML = '';

  groups.forEach(groupName => {
    const count = getGroupPreviewCount(groupName);
    const item = document.createElement('div');
    item.className = 'group-item';
    item.innerHTML = `
      <div style="display: flex; align-items: center; gap: 8px; flex: 1;">
        <span class="group-name">${groupName}</span>
        <span class="group-count">${count}</span>
      </div>
      <button class="group-delete" data-group="${groupName}">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" width="12" height="12">
          <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
        </svg>
      </button>
    `;

    // Open modal on click
    item.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('.group-delete')) return;
      openGroupModal(groupName);
    });

    // Delete group
    const delBtn = item.querySelector('.group-delete');
    delBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      showDeleteConfirmation(
        `Delete group "${groupName}"? Previews will be moved to "No Group".`,
        () => {
          groups = groups.filter(g => g !== groupName);
          // Reset group selects
          document.querySelectorAll('.preview-group-select').forEach(sel => {
            const select = sel as HTMLSelectElement;
            if (select.value === groupName) select.value = '';
          });
          localStorage.setItem('previewGroups', JSON.stringify(groups));
          updateGroupSelects();
          renderGroups();
          hideDeleteConfirmation();
          showToast(`Group "${groupName}" deleted`, 'info');
        }
      );
    });

    container.appendChild(item);
  });
}

// ─── Get group preview count ───────────────────────────────────────
export function getGroupPreviewCount(groupName: string): number {
  return Array.from(document.querySelectorAll('.preview-group-select'))
    .filter(sel => (sel as HTMLSelectElement).value === groupName).length;
}

// ─── Open group modal ──────────────────────────────────────────────
export function openGroupModal(groupName: string): void {
  const modal = document.getElementById('groupModal');
  const title = document.getElementById('modalTitle');
  const grid = document.getElementById('modalGrid');
  if (!modal || !title || !grid) return;

  title.textContent = groupName;
  grid.innerHTML = '';

  // Get all previews in this group
  const previews = Array.from(document.querySelectorAll('.preview')).filter(p => {
    const select = p.querySelector('.preview-group-select') as HTMLSelectElement;
    return select && select.value === groupName;
  });

  previews.forEach(preview => {
    const nameInput = preview.querySelector('.preview-title') as HTMLInputElement;
    const name = nameInput?.value || 'Untitled';
    const content = preview.querySelector('.preview-content');
    
    const card = document.createElement('div');
    card.className = 'modal-preview';
    
    const cardName = document.createElement('div');
    cardName.className = 'modal-preview-name';
    cardName.textContent = name;
    card.appendChild(cardName);

    const sectionsContainer = document.createElement('div');
    sectionsContainer.className = 'modal-preview-sections';

    if (content) {
      // Process both standalone sections and section rows
      const children = Array.from(content.children);
      
      children.forEach(child => {
        if (child.classList.contains('section-row')) {
          // This is a merged row - display sections side by side
          const rowDiv = document.createElement('div');
          rowDiv.className = 'modal-section-row';
          
          const sections = child.querySelectorAll('.section');
          sections.forEach(sec => {
            const el = sec as HTMLElement;
            const label = el.querySelector('.section-label')?.textContent || '';
            const bg = el.style.background;
            const labelColor = el.querySelector('.section-label') as HTMLElement;
            const color = labelColor?.style.color || '#fff';

            const sectionDiv = document.createElement('div');
            sectionDiv.className = 'modal-section modal-section-merged';
            sectionDiv.style.background = bg;
            sectionDiv.style.color = color;
            sectionDiv.textContent = label;
            rowDiv.appendChild(sectionDiv);
          });
          
          sectionsContainer.appendChild(rowDiv);
        } else if (child.classList.contains('section')) {
          // Standalone section
          const el = child as HTMLElement;
          const label = el.querySelector('.section-label')?.textContent || '';
          const bg = el.style.background;
          const labelColor = el.querySelector('.section-label') as HTMLElement;
          const color = labelColor?.style.color || '#fff';

          const sectionDiv = document.createElement('div');
          sectionDiv.className = 'modal-section';
          sectionDiv.style.background = bg;
          sectionDiv.style.color = color;
          sectionDiv.textContent = label;
          sectionsContainer.appendChild(sectionDiv);
        }
      });
    }

    card.appendChild(sectionsContainer);
    grid.appendChild(card);
  });

  modal.classList.add('open');
}

// ─── Update group selects ──────────────────────────────────────────
export function updateGroupSelects(): void {
  document.querySelectorAll('.preview-group-select').forEach(select => {
    const sel = select as HTMLSelectElement;
    const current = sel.value;
    sel.innerHTML = `<option value="">No Group</option>` + 
      groups.map(g => `<option value="${g}">${g}</option>`).join('');
    sel.value = current;
  });
}

// ─── Initialize ────────────────────────────────────────────────────
export function init(): void {
  // Load saved data
  loadAllPreviews();
  
  // Initial render
  renderGroups();
  updateGroupSelects();
  updateActivePreview();

  // Attach handlers to initial preview if it exists and wasn't loaded from storage
  const hasStoredPreviews = localStorage.getItem('allPreviews');
  if (!hasStoredPreviews) {
    const initialPreview = document.querySelector('.preview[data-preview-id="1"]') as HTMLElement;
    if (initialPreview) attachPreviewHandlers(initialPreview);
  }

  // Wire up buttons
  document.getElementById('addBtn')?.addEventListener('click', () => {
    const inp = document.getElementById('sectionLabel') as HTMLInputElement | null;
    if (!inp) return;
    const val = inp.value.trim();
    if (val) { addSection(val); inp.value = ''; inp.focus(); }
  });

  document.getElementById('addPreviewBtn')?.addEventListener('click', addPreview);
  document.getElementById('addGroupBtn')?.addEventListener('click', addGroup);

  document.getElementById('sectionLabel')?.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key === 'Enter') (document.getElementById('addBtn') as HTMLButtonElement | null)?.click();
  });
  
  // Paste with Ctrl+V
  document.addEventListener('keydown', (e: KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'v') {
      const target = e.target as HTMLElement;
      // Only paste if not in input/textarea
      if (target.tagName !== 'INPUT' && target.tagName !== 'TEXTAREA' && !target.isContentEditable) {
        e.preventDefault();
        pasteSection();
      }
    }
  });

  // Modal handlers
  document.getElementById('modalClose')?.addEventListener('click', () => {
    document.getElementById('groupModal')?.classList.remove('open');
  });

  document.getElementById('groupModal')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) {
      document.getElementById('groupModal')?.classList.remove('open');
    }
  });

  // Delete modal handlers
  document.getElementById('deleteModalClose')?.addEventListener('click', hideDeleteConfirmation);
  document.getElementById('deleteModalCancel')?.addEventListener('click', hideDeleteConfirmation);
  document.getElementById('deleteModalConfirm')?.addEventListener('click', () => {
    if (deleteCallback) {
      deleteCallback();
    }
  });

  document.getElementById('deleteModal')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) {
      hideDeleteConfirmation();
    }
  });

  // Create group modal handlers
  document.getElementById('createGroupModalClose')?.addEventListener('click', hideCreateGroupModal);
  document.getElementById('createGroupModalCancel')?.addEventListener('click', hideCreateGroupModal);
  document.getElementById('createGroupModalConfirm')?.addEventListener('click', () => {
    const input = document.getElementById('groupNameInput') as HTMLInputElement;
    if (createGroupCallback && input) {
      createGroupCallback(input.value);
    }
  });

  document.getElementById('createGroupModal')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) {
      hideCreateGroupModal();
    }
  });

  // Allow Enter key to submit group name
  document.getElementById('groupNameInput')?.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key === 'Enter') {
      document.getElementById('createGroupModalConfirm')?.click();
    }
  });

  // Set active preview on click
  document.addEventListener('click', (e: MouseEvent) => {
    const target = e.target as HTMLElement;
    const preview = target.closest('.preview') as HTMLElement;
    if (preview && preview.dataset.previewId) {
      activePreviewId = preview.dataset.previewId;
      updateActivePreview();
    }
  });

  // Enable drop on preview-content areas
  document.addEventListener('dragover', (e: DragEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('.preview-content')) {
      e.preventDefault();
    }
  });

  document.addEventListener('drop', (e: DragEvent) => {
    const target = e.target as HTMLElement;
    const previewContent = target.closest('.preview-content');
    if (previewContent && dragged && !target.closest('.section')) {
      e.preventDefault();
      previewContent.appendChild(dragged);
      saveAllPreviews();
    }
  });

  // Close color pickers on outside click
  document.addEventListener('click', (e: MouseEvent) => {
    const target = e.target as HTMLElement | null;
    if (!target?.closest('.color-picker-wrap')) {
      document.querySelectorAll<HTMLElement>('.color-picker').forEach(p => {
        p.classList.remove('open');
        p.style.display = 'none';
      });
    }
  });
}
