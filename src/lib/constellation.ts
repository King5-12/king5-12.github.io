import type { KnowledgeGraph, GraphNode, GraphModule } from './graph';

export interface ConstellationCallbacks {
	onHoverDoc?: (doc: GraphNode | null, x: number, y: number) => void;
	onClickDoc?: (doc: GraphNode) => void;
}

export interface ConstellationOptions {
	mode: 'full' | 'mini';
	activeDocId?: string | null;
	activeModuleId?: string | null;
	callbacks?: ConstellationCallbacks;
}

// 2D 凸包（Andrew's monotone chain）
function convexHull(pts: [number, number][]): [number, number][] {
	if (pts.length <= 2) return pts;
	const sorted = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
	const cross = (o: [number, number], a: [number, number], b: [number, number]) =>
		(a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
	const lower: [number, number][] = [];
	for (const p of sorted) {
		while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
		lower.push(p);
	}
	const upper: [number, number][] = [];
	for (let i = sorted.length - 1; i >= 0; i--) {
		const p = sorted[i];
		while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
		upper.push(p);
	}
	return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

function drawOrganicBlob(ctx: CanvasRenderingContext2D, pts: [number, number][], pad: number) {
	if (pts.length === 0) return;
	const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
	const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
	if (pts.length === 1) {
		ctx.beginPath();
		ctx.arc(pts[0][0], pts[0][1], pad * 1.15, 0, Math.PI * 2);
		return;
	}
	if (pts.length === 2) {
		const [a, b] = pts;
		const mx = (a[0] + b[0]) / 2;
		const my = (a[1] + b[1]) / 2;
		const rx = Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.5 + pad * 1.1;
		const ry = pad * 0.9;
		const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
		ctx.beginPath();
		ctx.ellipse(mx, my, rx, ry, ang, 0, Math.PI * 2);
		return;
	}
	const hull = convexHull(pts);
	const expanded: [number, number][] = hull.map(([x, y]) => {
		const dx = x - cx;
		const dy = y - cy;
		const d = Math.hypot(dx, dy) || 1;
		return [x + (dx / d) * pad, y + (dy / d) * pad];
	});
	const n = expanded.length;
	const mid = (i: number): [number, number] => [
		(expanded[i][0] + expanded[(i + 1) % n][0]) / 2,
		(expanded[i][1] + expanded[(i + 1) % n][1]) / 2,
	];
	ctx.beginPath();
	const start = mid(n - 1);
	ctx.moveTo(start[0], start[1]);
	for (let i = 0; i < n; i++) {
		const m = mid(i);
		ctx.quadraticCurveTo(expanded[i][0], expanded[i][1], m[0], m[1]);
	}
	ctx.closePath();
}

// 确定性向心力导向布局（类 D3-force / ECharts Graph）：所有节点向中心靠拢，同领域自然成簇
function computeForceLayout(graph: KnowledgeGraph) {
	const modules = graph.modules || [];
	const nodes = graph.nodes || [];
	const edges = graph.edges || [];
	const modById = Object.fromEntries(modules.map((m) => [m.id, m]));

	// 初始位置：按领域方位角在中心附近紧凑撒点
	const sim = nodes.map((n, i) => {
		const m = modById[n.moduleId];
		const a = ((m?.angle ?? 0) * Math.PI) / 180 + (((i * 37) % 100) / 100 - 0.5) * 0.9;
		const r = 75 + ((i * 53) % 70);
		return { id: n.id, mod: n.moduleId, x: Math.cos(a) * r, y: Math.sin(a) * r * 0.8, vx: 0, vy: 0 };
	});
	const byId = new Map(sim.map((s) => [s.id, s]));

	// 领域轻微锚点（让同领域自然靠在一起，但整体仍紧紧聚向中心）
	const modAnchor: Record<string, [number, number]> = {};
	for (const m of modules) {
		const a = (m.angle * Math.PI) / 180;
		modAnchor[m.id] = [Math.cos(a) * 145, Math.sin(a) * 110];
	}

	for (let iter = 0; iter < 320; iter++) {
		const alpha = 1 - iter / 320;

		// 1. 节点间斥力（避免重叠）
		for (let i = 0; i < sim.length; i++) {
			for (let j = i + 1; j < sim.length; j++) {
				const A = sim[i];
				const B = sim[j];
				let dx = B.x - A.x;
				let dy = B.y - A.y;
				const d2 = dx * dx + dy * dy || 1;
				const d = Math.sqrt(d2);
				const sameMod = A.mod === B.mod;
				const repulse = (sameMod ? 1650 : 2500) * alpha;
				const f = repulse / d2;
				dx /= d;
				dy /= d;
				A.vx -= dx * f;
				A.vy -= dy * f;
				B.vx += dx * f;
				B.vy += dy * f;
			}
		}

		// 2. 关联边弹簧引力（把相关节点拉向中心）
		for (const e of edges) {
			const A = byId.get(e.source);
			const B = byId.get(e.target);
			if (!A || !B) continue;
			const dx = B.x - A.x;
			const dy = B.y - A.y;
			const d = Math.hypot(dx, dy) || 1;
			const rest = A.mod === B.mod ? 58 : 110;
			const k = (d - rest) * (e.reason === 'topic' ? 0.032 : 0.018) * alpha;
			A.vx += (dx / d) * k;
			A.vy += (dy / d) * k;
			B.vx -= (dx / d) * k;
			B.vy -= (dy / d) * k;
		}

		// 3. 强向心引力 + 领域轻聚类引力
		for (const s of sim) {
			const anc = modAnchor[s.mod] || [0, 0];
			s.vx += (anc[0] - s.x) * 0.022 * alpha;
			s.vy += (anc[1] - s.y) * 0.022 * alpha;
			// 向心靠拢
			s.vx -= s.x * 0.016 * alpha;
			s.vy -= s.y * 0.016 * alpha;
			s.x += s.vx;
			s.y += s.vy;
			s.vx *= 0.58;
			s.vy *= 0.58;
		}
	}

	// 归一化居中并计算边界
	let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
	for (const s of sim) {
		if (s.x < minX) minX = s.x;
		if (s.x > maxX) maxX = s.x;
		if (s.y < minY) minY = s.y;
		if (s.y > maxY) maxY = s.y;
	}
	const midX = (minX + maxX) / 2;
	const midY = (minY + maxY) / 2;
	const pos: Record<string, { x: number; y: number }> = {};
	for (const s of sim) pos[s.id] = { x: s.x - midX, y: s.y - midY };
	return { pos, spanX: Math.max(120, maxX - minX), spanY: Math.max(120, maxY - minY) };
}

/**
 * 统一的向心力导向星图渲染器（支持滚轮缩放、画布平移、节点拖拽；首页与左上角小星图 100% 复用）
 */
export function mountConstellation(
	canvas: HTMLCanvasElement,
	graph: KnowledgeGraph,
	opts: ConstellationOptions
) {
	const ctx = canvas.getContext('2d');
	if (!ctx) return { destroy: () => {}, setFilter: (_: string | null) => {} };

	const isMini = opts.mode === 'mini';
	const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	const modules = graph.modules || [];
	const nodes = graph.nodes || [];
	const edges = graph.edges || [];

	const { pos, spanX, spanY } = computeForceLayout(graph);
	const nodesByMod: Record<string, GraphNode[]> = {};
	for (const n of nodes) (nodesByMod[n.moduleId] ||= []).push(n);

	const neighborsOf = (docId: string) => {
		const s = new Set<string>([docId]);
		for (const e of edges) {
			if (e.source === docId) s.add(e.target);
			else if (e.target === docId) s.add(e.source);
		}
		return s;
	};

	const stars = Array.from({ length: isMini ? 18 : 70 }, (_, i) => ({
		rx: ((i * 73) % 100) / 100,
		ry: ((i * 41 + 17) % 100) / 100,
		r: (isMini ? 0.45 : 0.65) + (i % 3) * 0.35,
		p: i * 0.7,
	}));

	// 视图变换（目标值 + 临界阻尼弹簧平滑追踪）
	let zoom = 1;
	let panX = 0;
	let panY = 0;
	let targetZoom = 1;
	let targetPanX = 0;
	let targetPanY = 0;
	let zoomV = 0;
	let panXV = 0;
	let panYV = 0;
	let hoverDocId: string | null = null;
	let pinnedDocId: string | null = null;
	let filterModId: string | null = opts.activeModuleId ?? null;
	let freshnessMode = false;
	let hitNodes: { doc: GraphNode; sx: number; sy: number; r: number }[] = [];
	const t0 = performance.now();
	let lastFrame = t0;

	const maxDist = Math.max(1, ...nodes.map((n) => Math.hypot(pos[n.id]?.x ?? 0, pos[n.id]?.y ?? 0)));

	// 临界阻尼弹簧步进
	const springStep = (cur: number, vel: number, target: number, dt: number, k = 68): [number, number] => {
		if (reduced) return [target, 0];
		const c = 2 * Math.sqrt(k);
		const nv = vel + (-k * (cur - target) - c * vel) * dt;
		return [cur + nv * dt, nv];
	};

	// 计算每篇文档的新鲜度 [0..1]（相对库内最新日期）
	const tsList = nodes.map((n) => (n.date ? Date.parse(n.date) : 0)).filter((x) => !Number.isNaN(x) && x > 0);
	const maxTs = tsList.length ? Math.max(...tsList) : Date.now();
	const minTs = tsList.length ? Math.min(...tsList) : maxTs - 86400000 * 60;
	const freshOf = (doc: GraphNode) => {
		const ts = doc.date ? Date.parse(doc.date) : 0;
		if (!ts || Number.isNaN(ts)) return 0.25;
		if (maxTs === minTs) return 1;
		return Math.max(0.15, Math.min(1, (ts - minTs) / (maxTs - minTs)));
	};

	// 交互状态：拖拽节点或平移画布
	let draggingDocId: string | null = null;
	let isPanning = false;
	let moved = false;
	let lastMx = 0;
	let lastMy = 0;
	let curScale = 1;

	const screenToWorld = (mx: number, my: number, W: number, H: number) => {
		const cx = W / 2 + panX;
		const cy = H / 2 + panY + (isMini ? 0 : 16);
		return { x: (mx - cx) / (curScale * zoom), y: (my - cy) / (curScale * zoom) };
	};

	const onWheel = (e: WheelEvent) => {
		e.preventDefault();
		const rect = canvas.getBoundingClientRect();
		const mx = e.clientX - rect.left;
		const my = e.clientY - rect.top;
		const factor = e.deltaY < 0 ? 1.12 : 0.89;
		const nextZoom = Math.max(0.55, Math.min(isMini ? 4.2 : 2.8, targetZoom * factor));
		const ratio = nextZoom / targetZoom;
		const offsetY = isMini ? 0 : 16;
		const cx = rect.width / 2 + targetPanX;
		const cy = rect.height / 2 + targetPanY + offsetY;
		targetPanX = mx - (mx - cx) * ratio - rect.width / 2;
		targetPanY = my - (my - cy) * ratio - rect.height / 2 - offsetY;
		targetZoom = nextZoom;
	};

	const onMouseDown = (e: MouseEvent) => {
		const rect = canvas.getBoundingClientRect();
		const mx = e.clientX - rect.left;
		const my = e.clientY - rect.top;
		lastMx = mx;
		lastMy = my;
		moved = false;
		const hit = hitNodes.find((h) => Math.hypot(h.sx - mx, h.sy - my) <= h.r + (isMini ? 6 : 9));
		if (hit) {
			draggingDocId = hit.doc.id;
			canvas.style.cursor = 'grabbing';
		} else {
			isPanning = true;
			canvas.style.cursor = 'grabbing';
		}
	};

	const onMouseMove = (e: MouseEvent) => {
		const rect = canvas.getBoundingClientRect();
		const mx = e.clientX - rect.left;
		const my = e.clientY - rect.top;

		if (draggingDocId) {
			if (Math.hypot(mx - lastMx, my - lastMy) > 3) moved = true;
			const w = screenToWorld(mx, my, rect.width, rect.height);
			pos[draggingDocId] = { x: w.x, y: w.y };
			opts.callbacks?.onHoverDoc?.(null, 0, 0);
			return;
		}
		if (isPanning) {
			if (Math.hypot(mx - lastMx, my - lastMy) > 3) moved = true;
			const dpx = mx - lastMx;
			const dpy = my - lastMy;
			panX += dpx;
			panY += dpy;
			targetPanX = panX;
			targetPanY = panY;
			panXV = 0;
			panYV = 0;
			lastMx = mx;
			lastMy = my;
			opts.callbacks?.onHoverDoc?.(null, 0, 0);
			return;
		}

		// 仅当指针在当前 canvas 范围内才触发命中检测
		if (mx < 0 || my < 0 || mx > rect.width || my > rect.height) {
			if (hoverDocId) {
				hoverDocId = null;
				opts.callbacks?.onHoverDoc?.(null, 0, 0);
			}
			return;
		}

		const hit = hitNodes.find((h) => Math.hypot(h.sx - mx, h.sy - my) <= h.r + (isMini ? 6 : 9)) || null;
		hoverDocId = hit ? hit.doc.id : null;
		canvas.style.cursor = hit ? 'pointer' : 'grab';
		opts.callbacks?.onHoverDoc?.(hit ? hit.doc : null, e.clientX, e.clientY);
	};

	const onMouseUp = () => {
		const wasDragDoc = draggingDocId;
		draggingDocId = null;
		isPanning = false;
		canvas.style.cursor = hoverDocId ? 'pointer' : 'grab';
		if (!moved && wasDragDoc) {
			const doc = nodes.find((n) => n.id === wasDragDoc);
			if (doc) opts.callbacks?.onClickDoc?.(doc);
		}
	};

	const onDblClick = () => {
		targetZoom = 1;
		targetPanX = 0;
		targetPanY = 0;
		pinnedDocId = null;
	};

	const onMouseLeave = () => {
		hoverDocId = null;
		draggingDocId = null;
		isPanning = false;
		opts.callbacks?.onHoverDoc?.(null, 0, 0);
	};

	canvas.style.cursor = 'grab';
	canvas.addEventListener('wheel', onWheel, { passive: false });
	canvas.addEventListener('mousedown', onMouseDown);
	window.addEventListener('mousemove', onMouseMove);
	window.addEventListener('mouseup', onMouseUp);
	canvas.addEventListener('dblclick', onDblClick);
	canvas.addEventListener('mouseleave', onMouseLeave);

	let raf = 0;
	let stopped = false;

	const draw = (now: number) => {
		if (stopped) return;
		if (!reduced) raf = requestAnimationFrame(draw);

		const dt = Math.max(0.001, Math.min(0.033, (now - lastFrame) / 1000));
		lastFrame = now;
		const t = now / 1000;
		const since = Math.max(0, (now - t0) / 1000);
		[zoom, zoomV] = springStep(zoom, zoomV, targetZoom, dt, 72);
		[panX, panXV] = springStep(panX, panXV, targetPanX, dt, 72);
		[panY, panYV] = springStep(panY, panYV, targetPanY, dt, 72);

		const dpr = Math.min(window.devicePixelRatio || 1, 2);
		const rect = canvas.getBoundingClientRect();
		const W = rect.width || (isMini ? 236 : 1200);
		const H = rect.height || (isMini ? 148 : 700);
		if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
			canvas.width = Math.round(W * dpr);
			canvas.height = Math.round(H * dpr);
		}

		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.clearRect(0, 0, W, H);

		for (const s of stars) {
			const a = 0.14 + 0.1 * Math.sin(t * 0.8 + s.p);
			ctx.fillStyle = `rgba(230, 201, 142, ${a})`;
			ctx.beginPath();
			ctx.arc(s.rx * W, s.ry * H, s.r, 0, Math.PI * 2);
			ctx.fill();
		}

		// 自动缩放使整个向心力导向图饱满居中，并避开顶部筛选栏与底部 Dock
		const padTop = isMini ? 16 : 86;
		const padBottom = isMini ? 16 : 124;
		const padX = isMini ? 16 : 72;
		curScale = Math.min((W - padX * 2) / spanX, (H - padTop - padBottom) / spanY);
		const S = curScale * zoom;
		const ox = W / 2 + panX;
		const oy = padTop + (H - padTop - padBottom) / 2 + panY;

		const focusId = hoverDocId || pinnedDocId || opts.activeDocId || null;
		const focusSet = focusId ? neighborsOf(focusId) : null;

		const screenPos: Record<string, { x: number; y: number; doc: GraphNode; prog: number }> = {};
		nodes.forEach((doc, idx) => {
			const p = pos[doc.id] || { x: 0, y: 0 };
			// 开场由内向外弹性蔓延
			const distNorm = Math.hypot(p.x, p.y) / maxDist;
			const rawP = reduced || isMini ? 1 : Math.max(0, Math.min(1, (since - distNorm * 0.45) / 0.85));
			const ease = 1 - Math.pow(1 - rawP, 3);
			const swayX = reduced || isMini || draggingDocId === doc.id ? 0 : Math.sin(t * 0.6 + idx * 1.1) * 1.8;
			const swayY = reduced || isMini || draggingDocId === doc.id ? 0 : Math.cos(t * 0.5 + idx * 1.3) * 1.6;
			screenPos[doc.id] = { x: ox + p.x * S * ease + swayX, y: oy + p.y * S * ease + swayY, doc, prog: rawP };
		});

		// 1. 柔和曲线星云边界（自动贴合向心聚拢后的领域簇）
		for (const m of modules) {
			const list = nodesByMod[m.id] || [];
			const pts: [number, number][] = list.map((d) => [screenPos[d.id].x, screenPos[d.id].y]);
			if (!pts.length) continue;
			const isZoneActive = !filterModId || filterModId === m.id;
			const blobPad = (isMini ? 7 : 26) * Math.min(1.25, Math.max(0.75, zoom));

			drawOrganicBlob(ctx, pts, blobPad);
			ctx.fillStyle = m.color + (isZoneActive ? '0d' : '04');
			ctx.fill();
			ctx.strokeStyle = m.color + (isZoneActive ? '3d' : '12');
			ctx.lineWidth = isMini ? 0.65 : 1;
			ctx.setLineDash(isMini ? [] : [4, 5]);
			ctx.stroke();
			ctx.setLineDash([]);

			if (!isMini) {
				const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
				const topY = Math.min(...pts.map((p) => p[1])) - blobPad - 6;
				ctx.fillStyle = m.color + (isZoneActive ? 'dd' : '40');
				ctx.font = '500 11.5px -apple-system, "PingFang SC", sans-serif';
				ctx.textAlign = 'center';
				ctx.fillText(`${m.name} · ${list.length}`, cx, topY);
			}
		}

		// 2. 文章关联连线与脉冲
		for (const e of edges) {
			const A = screenPos[e.source];
			const B = screenPos[e.target];
			if (!A || !B) continue;
			const isHot = focusId ? e.source === focusId || e.target === focusId : false;
			if (focusId && !isHot) continue;
			if (!focusId && filterModId && A.doc.moduleId !== filterModId && B.doc.moduleId !== filterModId) continue;
			if (!focusId && e.reason !== 'topic' && isMini) continue;

			const dx = B.x - A.x;
			const dy = B.y - A.y;
			const mx = (A.x + B.x) / 2 - dy * 0.08;
			const my = (A.y + B.y) / 2 + dx * 0.08;
			ctx.strokeStyle = isHot ? 'rgba(230, 201, 142, 0.82)' : 'rgba(230, 201, 142, 0.16)';
			ctx.lineWidth = isHot ? (isMini ? 1.1 : 1.6) : isMini ? 0.45 : 0.8;
			ctx.beginPath();
			ctx.moveTo(A.x, A.y);
			ctx.quadraticCurveTo(mx, my, B.x, B.y);
			ctx.stroke();

			if (!reduced && (isHot || (!isMini && !focusId && e.reason === 'topic' && since > 0.9))) {
				const lanes = isHot ? [0, 1] : [0];
				for (const lane of lanes) {
					let u = (t * (isHot ? 0.42 : 0.2) + e.weight * 0.19 + lane * 0.5) % 1;
					if (lane === 1) u = 1 - u;
					const mu = 1 - u;
					const px = mu * mu * A.x + 2 * mu * u * mx + u * u * B.x;
					const py = mu * mu * A.y + 2 * mu * u * my + u * u * B.y;
					ctx.fillStyle = lane === 1 ? 'rgba(240, 166, 184, 0.85)' : isHot ? '#f2d9a2' : 'rgba(230, 201, 142, 0.55)';
					ctx.beginPath();
					ctx.arc(px, py, isMini ? 1.5 : isHot ? 2.6 : 1.7, 0, Math.PI * 2);
					ctx.fill();
				}
			}
		}

		// 3. 真实文章节点
		const nextHits: typeof hitNodes = [];
		for (const doc of nodes) {
			const c = screenPos[doc.id];
			if (!c) continue;
			const isSelf = doc.id === focusId;
			const isNb = !focusSet || focusSet.has(doc.id);
			const modMatch = !filterModId || doc.moduleId === filterModId;
			const on = isNb && modMatch;
			const fresh = freshnessMode ? freshOf(doc) : 1;
			const r = isMini
				? (isSelf ? 3.4 : isNb && focusSet ? 2.2 : 1.5)
				: isSelf
					? 7.5
					: isNb && focusSet
						? 5.8
						: freshnessMode
							? 3.4 + fresh * 3.6
							: 4.6;

			ctx.globalAlpha = on ? (freshnessMode && !isSelf ? 0.22 + fresh * 0.78 : 1) : 0.16;
			if (isSelf || (!isMini && focusSet && isNb) || (!isMini && freshnessMode && fresh >= 0.82 && on)) {
				const glowColor = isSelf || (freshnessMode && fresh >= 0.82) ? '#e6c98e' : doc.color;
				const g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, r * 3.2);
				g.addColorStop(0, glowColor + '88');
				g.addColorStop(1, glowColor + '00');
				ctx.fillStyle = g;
				ctx.beginPath();
				ctx.arc(c.x, c.y, r * 3.2, 0, Math.PI * 2);
				ctx.fill();
			}

			ctx.fillStyle = isSelf || (freshnessMode && fresh >= 0.88) ? '#f2d9a2' : doc.color;
			ctx.beginPath();
			ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
			ctx.fill();

			if (on && ((!isMini && (zoom >= 0.8 || isSelf || (focusSet && isNb))) || (isMini && (zoom >= 1.5 || isSelf)))) {
				ctx.fillStyle = isSelf ? '#f2d9a2' : '#d8e0ef';
				ctx.font = `${isSelf ? (isMini ? '600 10px' : '600 12px') : isMini ? '9px' : '10.5px'} -apple-system, "PingFang SC", sans-serif`;
				ctx.textAlign = 'center';
				const label = doc.title.replace(/研究报告|深入研究|深度研究/g, '').trim();
				const maxLen = isMini ? 8 : 10;
				const short = label.length > maxLen ? label.slice(0, maxLen) + '…' : label;
				ctx.fillText(short, c.x, c.y + r + (isMini ? 10 : 13));
			}
			ctx.globalAlpha = 1;
			nextHits.push({ doc, sx: c.x, sy: c.y, r });
		}

		hitNodes = nextHits;
	};

	raf = requestAnimationFrame(draw);

	return {
		destroy: () => {
			stopped = true;
			cancelAnimationFrame(raf);
			canvas.removeEventListener('wheel', onWheel);
			canvas.removeEventListener('mousedown', onMouseDown);
			window.removeEventListener('mousemove', onMouseMove);
			window.removeEventListener('mouseup', onMouseUp);
			canvas.removeEventListener('dblclick', onDblClick);
			canvas.removeEventListener('mouseleave', onMouseLeave);
		},
		setFilter: (modId: string | null) => {
			filterModId = modId;
			pinnedDocId = null;
			if (!modId) {
				targetZoom = 1;
				targetPanX = 0;
				targetPanY = 0;
				return;
			}
			const list = nodesByMod[modId] || [];
			if (list.length) {
				const avgX = list.reduce((s, d) => s + (pos[d.id]?.x ?? 0), 0) / list.length;
				const avgY = list.reduce((s, d) => s + (pos[d.id]?.y ?? 0), 0) / list.length;
				targetZoom = 1.32;
				targetPanX = -avgX * curScale * targetZoom;
				targetPanY = -avgY * curScale * targetZoom;
			}
		},
		focusDoc: (docId: string | null) => {
			pinnedDocId = docId;
			if (!docId || !pos[docId]) return;
			targetZoom = 1.45;
			targetPanX = -pos[docId].x * curScale * targetZoom;
			targetPanY = -pos[docId].y * curScale * targetZoom;
		},
		setFreshness: (enabled: boolean) => {
			freshnessMode = enabled;
		},
	};
}
