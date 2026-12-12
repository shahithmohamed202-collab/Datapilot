import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@/app/theme-provider';
import { AppShell } from '@/components/layout/AppShell';
import { ToastProvider } from '@/components/ui/toast';
import { DashboardPage } from '@/pages/DashboardPage';
import { SettingsPage } from '@/pages/SettingsPage';

function mockApiFetch() {
  return vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    const url = typeof input === 'string' ? input : input instanceof Request ? input.url : '';
    if (url.includes('/users/me')) {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            success: true,
            message: 'Profile loaded',
            data: {
              user: {
                id: '507f1f77bcf86cd799439011',
                name: 'Alex Analyst',
                email: 'alex@datapilot.dev',
                role: 'user',
                accountStatus: 'active',
                emailVerified: true,
                profile: { title: 'Data Engineer' },
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              },
            },
            timestamp: new Date().toISOString(),
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );
    }

    return Promise.resolve(
      new Response(
        JSON.stringify({
          success: true,
          message: 'DataPilot API and database are healthy',
          data: {
            status: 'ok',
            service: 'datapilot-api',
            version: '0.1.0',
            environment: 'test',
            uptimeSeconds: 18,
            timestamp: new Date().toISOString(),
            database: {
              state: 'connected',
              connected: true,
            },
            capabilities: {
              csvParser: true,
              excelParser: true,
              transformations: true,
              authRoutesImplemented: true,
              datasetPipelineImplemented: true,
            },
          },
          timestamp: new Date().toISOString(),
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
  });
}

function renderWithProviders(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <MemoryRouter>{ui}</MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

describe('DataPilot Design System & Integrated UI', () => {
  it('renders AppShell navigation items and live backend health telemetry', async () => {
    const fetchSpy = mockApiFetch();

    renderWithProviders(
      <AppShell>
        <DashboardPage />
      </AppShell>,
    );

    expect(screen.getByRole('heading', { name: 'Overview' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Datasets' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Settings' })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('datapilot-api')).toBeInTheDocument();
      expect(screen.getByText('CSV Parser (Papa Parse)')).toBeInTheDocument();
      expect(screen.getByText('5 / 5')).toBeInTheDocument();
    });

    fetchSpy.mockRestore();
  });

  it('opens confirmation dialog for destructive Reset Preferences action', async () => {
    const fetchSpy = mockApiFetch();
    const user = userEvent.setup();

    renderWithProviders(<SettingsPage />);

    await user.click(screen.getByRole('button', { name: /Reset Preferences/i }));
    expect(screen.getByText('Reset workspace preferences?')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(screen.queryByText('Reset workspace preferences?')).not.toBeInTheDocument();
    });

    fetchSpy.mockRestore();
  });
});
