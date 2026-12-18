import { diffFields } from './diff.js';

describe('diffFields', () => {
  it('ne garde que les champs modifiés', () => {
    expect(
      diffFields(
        { title: 'A', minPlayers: 1, answers: ['x'] },
        { title: 'B', minPlayers: 1, answers: ['x', 'y'] },
      ),
    ).toEqual({
      title: { from: 'A', to: 'B' },
      answers: { from: ['x'], to: ['x', 'y'] },
    });
  });

  it('ignore les champs absents du patch', () => {
    expect(diffFields({ title: 'A' }, { title: undefined })).toEqual({});
  });
});
