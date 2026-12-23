import { afterEach, beforeEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { VirtualPatientPage } from './VirtualPatientPage';
import { studyTools } from '../lib/studyNavigation';
beforeEach(() => localStorage.clear());
afterEach(cleanup);

it('runs a timed role-play with a practice patient when no AI is connected and saves the transcript', () => {
  render(<VirtualPatientPage itemId="speak-2" />);
  expect(screen.getByRole('heading', { name: /Gout dietary advice/ })).toBeVisible();
  expect(screen.getByText(/practice patient/i)).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Start the role-play now' }));
  fireEvent.change(screen.getByLabelText('Your words to the patient'), { target: { value: 'Hello, I’m Dr Ahmed. What brings you in today?' } });
  fireEvent.click(screen.getByRole('button', { name: 'Speak to patient' }));
  expect(screen.getAllByText(/gout/i).length).toBeGreaterThan(1);
  fireEvent.click(screen.getByRole('button', { name: 'End role-play' }));
  expect(screen.getByRole('heading', { name: 'Role-play review' })).toBeVisible();
  expect(JSON.parse(localStorage.getItem('oet-virtual-patient-v1')!)[0].taskId).toBe('speak-2');
});

it('is listed with the study tools', () => {
  expect(studyTools.some(tool => tool.id === 'patient')).toBe(true);
});
