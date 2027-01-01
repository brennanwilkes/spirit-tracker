/**
 * The tooltip of the "!" and "?" store marks (store_status.js): hover with a mouse, tap on a touch screen.
 *
 * The marks sit inside store links, clickable rows and checkbox labels, so the click is caught on its way down and
 * goes no further: tapping a mark must not open the store or tick its box.
 */
export function installStoreMarkTips() {
	const $tip = document.createElement("div");
	$tip.className = "storeMarkTip";
	$tip.hidden = true;
	document.body.append($tip);
	let $open = null;

	const hide = () => {
		$tip.hidden = true;
		$open = null;
	};
	const show = ($mark) => {
		$open = $mark;
		$tip.textContent = $mark.getAttribute("aria-label");
		$tip.hidden = false;
		const r = $mark.getBoundingClientRect();
		const left = r.x + r.width / 2 - $tip.offsetWidth / 2;
		const above = r.top - $tip.offsetHeight - 8;
		$tip.style.left = `${Math.max(6, Math.min(document.documentElement.clientWidth - $tip.offsetWidth - 6, left))}px`;
		$tip.style.top = `${above < 6 ? r.bottom + 8 : above}px`;
	};

	document.addEventListener("click", (e) => {
		const $mark = e.target.closest(".storeMark");
		if ($mark === null) {
			hide();
			return;
		}
		e.preventDefault();
		e.stopPropagation();
		// A mouse already opened it by hovering, so only a tap closes it again.
		if ($open === $mark && e.pointerType !== "mouse") hide();
		else show($mark);
	}, true);
	document.addEventListener("pointerover", (e) => {
		if (e.pointerType !== "mouse") return;
		const $mark = e.target.closest(".storeMark");
		if ($mark !== null) show($mark);
		else if ($open !== null) hide();
	});
	document.addEventListener("keydown", (e) => {
		if (e.key === "Escape") hide();
	});
	window.addEventListener("scroll", hide, { passive: true, capture: true });
	window.addEventListener("hashchange", hide);
}
