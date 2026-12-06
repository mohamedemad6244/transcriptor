'use strict';

// Use the same system fallback as the React app; keep preview preferences local.
const previewThemeKey = 'meetscribe-preview-theme';
let initialDark = matchMedia('(prefers-color-scheme: dark)').matches;
try {
  const saved = localStorage.getItem(previewThemeKey);
  if (saved === 'light' || saved === 'dark') initialDark = saved === 'dark';
} catch { /* Local file storage can be disabled. */ }
document.documentElement.classList.toggle('dark', initialDark);
function activitySummary() {
  const scoped = ['project', 'ask', 'digest'].includes(route);
  const source = route === 'meeting' ? outcomes.filter(item => item.m === index) : outcomes;
  let rows, heading, unit;
  if (route === 'tasks') {
    heading = 'Task review status';
    unit = 'tasks';
    rows = ['In review', 'Approved', 'Sent to Odoo'].map(label =>
      [label, Object.values(taskState).filter(status => status === label).length]);
  } else if (scoped || route === 'meeting' || route === 'gaps') {
    heading = route === 'meeting' ? 'Meeting outcomes' : scoped ? 'Project outcomes' : 'Requirement review';
    unit = route === 'gaps' ? 'questions' : 'items';
    const items = source.filter(item => !scoped || meetings[item.m].project === index);
    rows = route === 'gaps'
      ? [['Open', items.filter(item => item.k === 'Gap').length - resolved.size], ['Resolved', resolved.size]]
      : [['Decisions', 'Decision'], ['Tasks', 'Task'], ['Questions', 'Gap']].map(([label,kind]) =>
          [label, items.filter(item => item.k === kind).length]);
  } else if (['overview','meetings','projects','usage'].includes(route)) {
    heading = 'Recorded time by project';
    unit = 'min';
    rows = projects.map((project,i) => [project.name, meetings.reduce((sum,m) => sum + (m.project === i ? m.length : 0), 0)]);
  } else {
    return '';
  }
  const total = rows.reduce((sum,row) => sum + row[1], 0);
  return '<figure class="brief-chart"><figcaption>'+heading+'</figcaption><div class="chart-total">'+total+' <small>'+unit+'</small></div>'+
    rows.map(([label,value],i) => '<div class="chart-row"><span>'+esc(label)+'</span><b>'+value+'</b><div class="chart-track"><i style="--portion:'+(total ? value / total * 100 : 0)+'%;--series:var(--series-'+i+')"></i></div></div>').join('')+'</figure>';
}

// Fine contours provide a consistent visual signature on project covers.
function drawNeonRecords() {
  for (const canvas of document.querySelectorAll('.miniart canvas, .hero canvas')) {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) continue;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const ctx = canvas.getContext('2d');
    ctx.scale(ratio,ratio);
    const phase = Number(canvas.dataset.art) * .8;
    for (let line=0; line<27; line++) {
      const t = line/26;
      ctx.beginPath();
      for (let x=0; x<=width+3; x+=3) {
        const u=x/width;
        const y=height*(.4 + .61*t + .2*Math.sin(u*5 + t*1.4 + phase) - .34*u);
        if (x===0) ctx.moveTo(x,y); else ctx.lineTo(x,y);
      }
      ctx.strokeStyle = 'rgba(120,170,255,'+(.16+.23*t)+')';
      ctx.stroke();
    }
  }
}
const systemMotion = matchMedia('(prefers-reduced-motion: reduce)');
let motionStopped = false;
let activeTransition;
const cuePositions = new Map();

function syncMotion() {
  const stopped = motionStopped || systemMotion.matches;
  document.documentElement.classList.toggle('still', stopped);
  const button = document.querySelector('[data-studio-motion]');
  if (button) {
    button.textContent = stopped ? 'Motion off' : 'Motion on';
    button.setAttribute('aria-pressed', String(!stopped));
    button.disabled = systemMotion.matches;
    button.title = systemMotion.matches ? 'Using your reduced-motion setting' : 'Toggle interface motion';
  }
  if (stopped) activeTransition?.skipTransition();
}
systemMotion.addEventListener('change', syncMotion);

function transitionStudioPage(update) {
  activeTransition?.skipTransition();
  const reduced = motionStopped || systemMotion.matches;
  if (reduced || !document.startViewTransition) {
    update();
    if (!reduced) document.querySelector('main').animate(
      [{opacity:.5, transform:'translateY(4px)'}, {opacity:1, transform:'none'}],
      {duration:180,easing:'ease-out'}
    );
    return;
  }
  const transition = document.startViewTransition(update);
  activeTransition = transition;
  transition.finished.then(() => {
    if (activeTransition === transition) activeTransition = null;
  });
}

function cueDeck(meetingIndex) {
  const clips = outcomes.filter(item => item.m === meetingIndex);
  if (!clips.length) return '';
  const position = cuePositions.get(meetingIndex) || 0;
  const item = clips[position];
  const markerPositions = clips.map(clip => {
    const [minutes,seconds] = clip.time.split(':').map(Number);
    return (minutes * 60 + seconds) / (meetings[meetingIndex].length * 60) * 100;
  });
  const markers = markerPositions.map((percent,i) => '<i class="'+(i===position?'current':'')+'" style="left:'+percent+'%"></i>').join('');
  return '<section class="cue-deck" aria-label="Meeting cue sheet" data-cue-deck="'+meetingIndex+'"><div class="cue-info">'+tile('Headphones','mint')+'<div><small>Meeting cue sheet</small><strong>'+esc(meetings[meetingIndex].name)+'</strong></div></div><div class="cue-middle"><div class="cue-wave" aria-hidden="true">'+markers+'</div><small>'+esc(item.who)+' · '+esc(item.title)+'</small></div><div class="cue-controls"><button data-cue-step="-1" aria-label="Previous excerpt">‹</button><a class="cue-time" href="'+url('meeting',meetingIndex,outcomes.indexOf(item))+'" aria-label="Open transcript at '+item.time+'">'+item.time+' ↗</a><button data-cue-step="1" aria-label="Next excerpt">›</button></div></section>';
}

function storePreviewTheme(dark) {
  try { localStorage.setItem(previewThemeKey, dark ? 'dark' : 'light'); }
  catch { /* Theme switching also works without storage. */ }
}

function mountStudioObjects() {
  const shellBrand = document.querySelector('.brand');
  if (shellBrand) shellBrand.innerHTML = '<span class="app-mark">'+icon('AudioLines')+'</span>MeetScribe';
  const heroEl = document.querySelector('.hero');
  if (heroEl) {
    const motif = document.createElement('div');
    motif.className = 'signal-emblem';
    motif.setAttribute('aria-hidden','true');
    motif.innerHTML = '<div class="signal-plate">'+[3,11,18,7,13,3].map((height,i)=>'<i style="--height:'+height+';--beat:'+i+'"></i>').join('')+'</div>';
    heroEl.append(motif);
    const summary = activitySummary();
    if (summary) {
      heroEl.classList.add('has-chart');
      heroEl.insertAdjacentHTML('beforeend', summary);
    }
    if (route === 'overview') {
      heroEl.querySelector('h1').textContent = 'Good morning, Mariam';
      const pending = Object.values(taskState).filter(state => state === 'In review').length;
      heroEl.querySelector('p').textContent = pending ? pending+' action item'+(pending === 1 ? ' is' : 's are')+' waiting for review.' : 'Everything is up to date.';
    }
    if (route === 'overview' || route === 'meeting') heroEl.insertAdjacentHTML('afterend', cueDeck(route === 'overview' ? 0 : index));
  }
  const themeButton = document.querySelector('[data-theme]');
  themeButton?.insertAdjacentHTML('beforebegin','<button class="motion-toggle" data-studio-motion></button>');
  syncMotion();
}

document.addEventListener('click', event => {
  const toggle = event.target.closest('[data-studio-motion]');
  if (toggle) {
    motionStopped = !motionStopped;
    syncMotion();
    return;
  }
  const button = event.target.closest('[data-cue-step]');
  if (!button) return;
  const deck = button.closest('[data-cue-deck]');
  const id = Number(deck.dataset.cueDeck);
  const count = outcomes.filter(item => item.m === id).length;
  const step = Number(button.dataset.cueStep);
  cuePositions.set(id, ((cuePositions.get(id) || 0) + step + count) % count);
  deck.outerHTML = cueDeck(id);
  document.querySelector('[data-cue-step="'+step+'"]').focus({preventScroll:true});
});
