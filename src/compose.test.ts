import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

type Service = {
	image: string;
	ports?: string[];
	environment?: Record<string, string>;
	healthcheck?: { test: string[] };
};

const compose = parse(readFileSync('compose.yaml', 'utf8')) as { services: Record<string, Service> };
const services = Object.entries(compose.services);
const envExample = readFileSync('.env.example', 'utf8');

describe('compose.yaml', () => {
	it('defines db and storage', () => {
		expect(Object.keys(compose.services).sort()).toEqual(['db', 'storage']);
	});

	it.each(services)('%s publishes ports on 127.0.0.1 only', (_name, service) => {
		expect(service.ports?.length).toBeGreaterThan(0);
		for (const port of service.ports ?? []) {
			expect(port).toMatch(/^127\.0\.0\.1:\d+:\d+$/);
		}
	});

	it.each(services)('%s pins its image to a specific version', (_name, service) => {
		const tag = service.image.split(':')[1];
		expect(tag).toBeDefined();
		expect(tag).toMatch(/^\d+\.\d+/);
		expect(tag).not.toBe('latest');
	});

	it.each(services)('%s has a healthcheck', (_name, service) => {
		expect(service.healthcheck?.test.length).toBeGreaterThan(1);
	});

	it.each(services)('%s takes credentials from .env with no default', (_name, service) => {
		for (const value of Object.values(service.environment ?? {})) {
			expect(value).toMatch(/^\$\{[A-Z_0-9]+:\?[^}]+\}$/);
		}
	});

	it('has every referenced variable in .env.example', () => {
		const names = JSON.stringify(compose).match(/\$\{[A-Z_0-9]+:\?/g) ?? [];
		expect(names.length).toBeGreaterThan(0);
		for (const match of names) {
			const name = match.slice(2, -2);
			expect(envExample).toMatch(new RegExp(`^${name}=.+`, 'm'));
		}
	});
});
