import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import RolePermissionsModal from './RolePermissionsModal.svelte';

describe('RolePermissionsModal', () => {
  const roles = [
    { object_id: 'role-2', object_name: 'Bravo', position: 10 },
    { object_id: 'role-3', object_name: 'Charlie', position: 30 },
    { object_id: 'role-1', object_name: 'Alpha', position: 20 }
  ];

  const metadata = {
    ROSTER: { name: 'Roster', description: 'Roster access' },
    POLL: { name: 'Poll', description: 'Poll access' }
  };

  const config = {
    features: [
      {
        type: 'ROSTER',
        enabled: true,
        options: [
          { name: 'view_role', values: ['role-1'] },
          { name: 'create_role', values: ['role-2'] },
          { name: 'manage_role', values: [] }
        ]
      },
      {
        type: 'POLL',
        enabled: true,
        options: [
          { name: 'view_role', values: ['role-2'] },
          { name: 'create_role', values: [] },
          { name: 'manage_role', values: [] }
        ]
      }
    ]
  };

  function getRoleButton(name: string) {
    return screen.getByRole('button', { name: new RegExp(name, 'i') });
  }

  it('filters roles and shows grouped permissions for the selected role', async () => {
    render(RolePermissionsModal, {
      props: {
        open: true,
        config,
        metadata,
        roles
      }
    });

    expect(screen.getByText('Role Permissions')).toBeInTheDocument();
    expect(getRoleButton('Alpha')).toBeInTheDocument();
    expect(getRoleButton('Bravo')).toBeInTheDocument();
    expect(
      screen
        .getAllByRole('button')
        .filter((element) => /Alpha|Bravo|Charlie/.test(element.textContent ?? ''))
        .map((element) => element.textContent?.replace(/\s+/g, ' ').trim())
    ).toEqual(['Charlie 0', 'Alpha 1', 'Bravo 2']);

    const search = screen.getByPlaceholderText('Search roles...');
    await fireEvent.input(search, { target: { value: 'brav' } });

    expect(screen.queryByRole('button', { name: /Alpha/i })).not.toBeInTheDocument();
    expect(getRoleButton('Bravo')).toBeInTheDocument();

    await fireEvent.click(getRoleButton('Bravo'));

    expect(screen.getByText('Selected role')).toBeInTheDocument();
    expect(screen.getByText('Roster')).toBeInTheDocument();
    expect(screen.getByText('Poll')).toBeInTheDocument();
    expect(screen.getByLabelText('Create Roster for Bravo')).toBeChecked();
    expect(screen.getByLabelText('View Poll for Bravo')).toBeChecked();
  });

  it('shows an empty state when no enabled access-role features are available', () => {
    render(RolePermissionsModal, {
      props: {
        open: true,
        config: {
          features: [{ type: 'ROSTER', enabled: false, options: [{ name: 'view_role', values: ['role-1'] }] }]
        },
        metadata,
        roles
      }
    });

    expect(screen.getByText('No enabled access-role features')).toBeInTheDocument();
  });

  it('applies draft changes without mutating until apply is clicked', async () => {
    const onApply = vi.fn();

    render(RolePermissionsModal, {
      props: {
        open: true,
        config,
        metadata,
        roles,
        onApply
      }
    });

    await fireEvent.click(getRoleButton('Alpha'));
    const createRoster = screen.getByLabelText('Create Roster for Alpha');
    expect(createRoster).not.toBeChecked();

    await fireEvent.click(createRoster);
    expect(onApply).not.toHaveBeenCalled();

    await fireEvent.click(screen.getByText('Apply'));

    expect(onApply).toHaveBeenCalledTimes(1);
    const nextConfig = onApply.mock.calls[0][0];
    const rosterCreateRole = nextConfig.features[0].options.find((option: any) => option.name === 'create_role');
    expect(rosterCreateRole.values).toContain('role-1');
  });
});
