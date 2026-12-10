alter table public.community_profiles
  drop constraint community_profiles_avatar_animal_check;

alter table public.community_profiles
  add constraint community_profiles_avatar_animal_check
  check (avatar_animal in (
    'fox', 'cat', 'dog', 'owl', 'bear', 'rabbit', 'turtle', 'penguin',
    'lion', 'tiger', 'elephant', 'giraffe', 'monkey', 'panda', 'koala',
    'deer', 'wolf', 'frog', 'dolphin', 'whale', 'hedgehog', 'raccoon',
    'otter', 'parrot'
  ));
