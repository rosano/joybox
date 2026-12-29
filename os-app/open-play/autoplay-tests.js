const { strictEqual, deepStrictEqual } = require('assert');
const { JSDOM } = require('jsdom');

const mod = require('./autoplay.js').default;

const origin = 'https://app.example.org';
const youtube = {
	$JBXDocumentIsInbox: true,
	JBXDocumentURL: 'https://example.org/first',
	JBXDocumentEmbedURL: 'https://www.youtube-nocookie.com/embed/blank?start=8#test',
};
const vimeo = Object.assign({}, youtube, {
	JBXDocumentURL: 'https://example.org/second',
	JBXDocumentEmbedURL: 'https://player.vimeo.com/video/0?autoplay=0&h=test',
});

describe('JBXAutoplayPlayer', function () {

	it('keeps the first selection manual and enables YouTube events for this origin', function () {
		const player = mod.JBXAutoplayPlayer(youtube, false, origin);
		strictEqual(player.origin, 'https://www.youtube-nocookie.com');
		strictEqual(player.searchParams.get('enablejsapi'), '1');
		strictEqual(player.searchParams.get('origin'), origin);
		strictEqual(player.searchParams.get('autoplay'), '0');
		strictEqual(player.searchParams.get('start'), '8');
		strictEqual(player.hash, '#test');
	});

	it('only requests autoplay on the next embed and leaves the document unchanged', function () {
		const source = vimeo.JBXDocumentEmbedURL;
		const player = mod.JBXAutoplayPlayer(vimeo, true, origin);
		deepStrictEqual(player.searchParams.getAll('autoplay'), ['1']);
		strictEqual(player.searchParams.get('h'), 'test');
		strictEqual(vimeo.JBXDocumentEmbedURL, source);
	});

	it('uses the canonical YouTube origin for an embed without www', function () {
		const item = Object.assign({}, youtube, {
			JBXDocumentEmbedURL: 'https://youtube.com/embed/blank',
		});
		const player = mod.JBXAutoplayPlayer(item, true, origin);
		strictEqual(player.origin, 'https://www.youtube.com');
		strictEqual(player.searchParams.get('autoplay'), '1');
	});

	it('leaves unsupported or invalid embeds alone', function () {
		[undefined, 'invalid', 'https://www.youtube.com.example.org/embed/blank', 'https://player.vimeo.com/foo', 'http://www.youtube.com/embed/blank'].forEach(function (JBXDocumentEmbedURL) {
			strictEqual(mod.JBXAutoplayPlayer(Object.assign({}, youtube, {
				JBXDocumentEmbedURL,
			}), true, origin), undefined);
		});
	});

});

describe('JBXAutoplayNext', function () {

	const items = [youtube, { $JBXDocumentIsInbox: true }, vimeo, Object.assign({}, youtube, {
		$JBXDocumentIsInbox: false,
	})];

	it('skips unplayable entries and stops before the private collection', function () {
		strictEqual(mod.JBXAutoplayNext(items, youtube), vimeo);
		strictEqual(mod.JBXAutoplayNext(items, vimeo), undefined);
	});

	it('does not restart when the current item is filtered out', function () {
		strictEqual(mod.JBXAutoplayNext(items.slice(1), youtube), undefined);
	});

});

describe('JBXAutoplayWatch', function () {

	[youtube, vimeo].forEach(function (item) {
		const player = mod.JBXAutoplayPlayer(item, false, origin);

		it('only accepts end events from the current player at ' + player.origin, function () {
			const view = new JSDOM('<iframe></iframe>').window;
			const frame = view.document.querySelector('iframe');
			const calls = [];
			frame.contentWindow.postMessage = function (message, target) {
				strictEqual(target, player.origin);
				calls.push(JSON.parse(message));
			};

			let count = 0;
			const watch = mod.JBXAutoplayWatch(frame, player, function () {
				count++;
			});

			frame.dispatchEvent(new view.Event('load'));
			const message = function (data, source = frame.contentWindow, origin = player.origin) {
				view.dispatchEvent(new view.MessageEvent('message', {
					data,
					source,
					origin,
				}));
			};

			const state = JSON.stringify({ event: 'onStateChange', info: 0 });
			const ended = { event: 'ended' };
			const event = item === youtube ? state : ended;
			if (item === youtube) {
				strictEqual(calls[0].event, 'listening');
				deepStrictEqual(calls[1].args, ['onStateChange']);
			} else {
				deepStrictEqual(calls[0], { method: 'addEventListener', value: 'ended' });
			}

			const countBeforeReady = calls.length;
			message({ event: item === youtube ? 'onReady' : 'ready' });
			strictEqual(calls.length, countBeforeReady + 1);
			deepStrictEqual(calls[countBeforeReady], calls[countBeforeReady - 1]);

			message(event, view);
			message(event, frame.contentWindow, origin);
			message('invalid');
			message(null);
			message({ event: 'onStateChange', info: 2 });
			message(item === youtube ? ended : state);
			strictEqual(count, 0);

			message(event);
			strictEqual(count, 1);

			watch.destroy();
			message(event);
			strictEqual(count, 1);
			view.close();
		});
	});

});
