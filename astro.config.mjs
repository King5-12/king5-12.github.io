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
