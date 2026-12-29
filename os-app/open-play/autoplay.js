const mod = {

	_JBXAutoplayEmbed (item) {
		if (!item.$JBXDocumentIsInbox || !item.JBXDocumentURL || !item.JBXDocumentEmbedURL) {
			return;
		}

		let url;
		try {
			url = new URL(item.JBXDocumentEmbedURL);
		} catch {
			return;
		}

		if (['https://youtube.com', 'https://youtube-nocookie.com'].includes(url.origin)) {
			url.hostname = 'www.' + url.hostname;
		}

		if (['https://www.youtube.com', 'https://www.youtube-nocookie.com'].includes(url.origin) && /^\/embed\/[\w-]+\/?$/.test(url.pathname)) {
			return url;
		}

		if (url.origin === 'https://player.vimeo.com' && /^\/video\/\d+\/?$/.test(url.pathname)) {
			return url;
		}
	},

	JBXAutoplayPlayer (item, autoplay, origin) {
		const url = mod._JBXAutoplayEmbed(item);
		if (!url) {
			return;
		}

		if (url.origin !== 'https://player.vimeo.com') {
			url.searchParams.set('enablejsapi', '1');
			url.searchParams.set('origin', origin);
		}

		url.searchParams.set('autoplay', autoplay ? '1' : '0');
		return url;
	},

	JBXAutoplayNext (items, current) {
		const index = items.indexOf(current);
		if (index < 0 || !current.$JBXDocumentIsInbox) {
			return;
		}

		return items.slice(index + 1).find(mod._JBXAutoplayEmbed);
	},

	JBXAutoplayWatch (frame, player, dispatchEnded) {
		const youtube = player.origin !== 'https://player.vimeo.com';
		const view = frame.ownerDocument.defaultView;

		const send = function (data) {
			frame.contentWindow.postMessage(JSON.stringify(data), player.origin);
		};

		const subscribe = function () {
			if (youtube) {
				send({ event: 'command', func: 'addEventListener', args: ['onStateChange'], id: 1, channel: 'widget' });
			} else {
				send({ method: 'addEventListener', value: 'ended' });
			}
		};

		const load = function () {
			if (youtube) {
				send({ event: 'listening', id: 1, channel: 'widget' });
			}

			subscribe();
		};

		const receive = function (event) {
			if (event.origin !== player.origin || !event.source || event.source !== frame.contentWindow) {
				return;
			}

			let data = event.data;
			if (typeof data === 'string') {
				try {
					data = JSON.parse(data);
				} catch {
					return;
				}
			}

			if (!data) {
				return;
			}

			if (data.event === (youtube ? 'onReady' : 'ready')) {
				return subscribe();
			}

			if (youtube ? data.event === 'onStateChange' && data.info === 0 : data.event === 'ended') {
				dispatchEnded();
			}
		};

		frame.addEventListener('load', load);
		view.addEventListener('message', receive);

		return {
			destroy () {
				frame.removeEventListener('load', load);
				view.removeEventListener('message', receive);
			},
		};
	},

};

export default mod;
