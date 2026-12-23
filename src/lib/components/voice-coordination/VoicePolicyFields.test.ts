import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, it } from 'vitest';
import VoicePolicyFields from '../../../test/VoicePolicyHarness.svelte';
import { emptyVoicePolicy } from '$lib/types/voiceCoordination';
afterEach(cleanup);
describe('voice setup',()=>{
  it('standalone setup does not expose roster lifecycle settings or bot assignments',()=>{
    render(VoicePolicyFields,{props:{value:emptyVoicePolicy(),channels:[{id:'1',name:'Command'},{id:'2',name:'Alpha'}],roles:[]}});
    expect(screen.getByLabelText('Command channel')).toBeInTheDocument();
    expect(screen.queryByText('Comms starts and stops with the roster.')).not.toBeInTheDocument();
    expect(screen.queryByText(/assign.*bot/i)).not.toBeInTheDocument();
  });
  it('roster setup exposes leadership controls and lifecycle copy',()=>{
    render(VoicePolicyFields,{props:{value:emptyVoicePolicy(true),roster:true,channels:[{id:'command',name:'Command'},{id:'alpha',name:'Alpha'}],roles:[]}});
    expect(screen.getByLabelText('Command VC group')).toBeInTheDocument();
    expect(screen.getByLabelText('Include roster owner and role leaders')).toBeChecked();
    expect(screen.getByText('Comms starts and stops with the roster.')).toBeInTheDocument();
    expect(screen.queryByLabelText(/Start with roster voice channels/i)).not.toBeInTheDocument();
  });
  it('excludes command from the audience when source changes',async()=>{
    const value={...emptyVoicePolicy(),sourceId:'1',destinationIds:['2']};
    render(VoicePolicyFields,{props:{value,channels:[{id:'1',name:'Command'},{id:'2',name:'Alpha'}],roles:[]}});
    await fireEvent.change(screen.getByLabelText('Command channel'),{target:{value:'2'}});
    expect(screen.queryByRole('checkbox',{name:'Alpha'})).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox',{name:'Command'})).not.toBeChecked();
  });
});
