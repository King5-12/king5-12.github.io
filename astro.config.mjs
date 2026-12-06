// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';

export default defineConfig({
	site: 'https://king5-12.github.io',
	integrations: [
		starlight({
			title: 'King5-12 知识库',
			defaultLocale: 'root',
			locales: {
				root: {
					label: '简体中文',
					lang: 'zh-CN',
				},
			},
			social: [
				{ icon: 'github', label: 'GitHub', href: 'https://github.com/King5-12' },
			],
			customCss: ['./src/styles/custom.css'],
			components: {
				PageTitle: './src/components/PageTitle.astro',
				Sidebar: './src/components/Sidebar.astro',
				TableOfContents: './src/components/RightPanel.astro',
			},
			head: [
				{
					tag: 'script',
					attrs: { type: 'module' },
					content: `
						import mermaid from 'https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs';
						const renderMermaid = async () => {
							const blocks = document.querySelectorAll('pre[data-language="mermaid"]');
							if (!blocks.length) return;
							const isDark = document.documentElement.dataset.theme === 'dark';
							mermaid.initialize({ startOnLoad: false, theme: isDark ? 'dark' : 'default' });
							for (const pre of blocks) {
								const code = pre.querySelector('code')?.innerText || pre.innerText;
								const div = document.createElement('div');
								div.className = 'mermaid';
								div.style.textAlign = 'center';
								div.textContent = code;
								pre.closest('.expressive-code')?.replaceWith(div) ?? pre.replaceWith(div);
							}
							await mermaid.run({ querySelector: '.mermaid' });
						};
						if (document.readyState === 'loading') {
							document.addEventListener('DOMContentLoaded', renderMermaid);
						} else {
							renderMermaid();
						}
					`,
				},
			],
			sidebar: [
				{
					label: '开源项目研究',
					items: [{ autogenerate: { directory: 'research' } }],
				},
				{
					label: '横向对比报告',
					items: [{ autogenerate: { directory: 'comparisons' } }],
				},
				{
					label: 'Prompt 提示词库',
					items: [{ autogenerate: { directory: 'prompts' } }],
				},
			],
		}),
	],
});
