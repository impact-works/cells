CREATE TABLE engagement (day TEXT NOT NULL, source TEXT NOT NULL, event TEXT NOT NULL, total INTEGER NOT NULL DEFAULT 1, PRIMARY KEY(day,source,event));
