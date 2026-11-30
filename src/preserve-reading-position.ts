import { getReloadingPdfView, type ActivePdfView } from './obsidian-pdf-internals';

const POLL_INTERVAL_MS = 50;
const WATCH_MS = 2000;

/** Capture the view before a write; call the returned function after it succeeds. */
export function preserveReadingPosition(pdfView: ActivePdfView): (() => void) | null {
	const { file, leaf, containerEl } = pdfView;
	const win = containerEl.ownerDocument.defaultView ?? window;
	const page = pdfView.getCurrentPageNumber();
	if (page < 1) return null;

	let originalDocument: unknown;
	try {
		originalDocument = pdfView.getPdfJsDocument();
	} catch {
		return null;
	}
	const scale = pdfView.getScaleValue();
	const scroller = pdfView.getScrollContainer();
	const scrollTop = scroller?.scrollTop;
	const scrollLeft = scroller?.scrollLeft;

	return () => {
		const startedAt = Date.now();
		const poll = () => {
			if (!leaf.view.containerEl.isConnected || Date.now() - startedAt > WATCH_MS) return;
			const view = getReloadingPdfView(leaf);
			if (view && view.file !== file) return;

			// The old viewer can disappear before its replacement has a document
			// and a scale. Wait for that initial layout before restoring offsets.
			const currentScale = view?.getScaleValue();
			if (!view || view.getPageCount() < page || (scale && !currentScale)
				|| view.getPdfJsDocument() === originalDocument) {
				win.setTimeout(poll, POLL_INTERVAL_MS);
				return;
			}

			if (scale && scale !== currentScale) view.setScaleValue(scale);
			if (view.getCurrentPageNumber() !== page) view.goToPage(page);
			const newScroller = view.getScrollContainer();
			if (newScroller && scrollTop !== undefined && scrollLeft !== undefined) {
				newScroller.scrollTop = scrollTop;
				newScroller.scrollLeft = scrollLeft;
			}
		};
		win.setTimeout(poll, POLL_INTERVAL_MS);
	};
}
