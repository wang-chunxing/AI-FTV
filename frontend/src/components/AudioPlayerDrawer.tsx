import React from 'react';
import { Drawer, Typography } from 'antd';
import { CloseOutlined } from '@ant-design/icons';
import AudioPlayer from './AudioPlayer';
import { PodcastTask } from '../types';

const { Text } = Typography;

interface AudioPlayerDrawerProps {
  visible: boolean;
  onClose: () => void;
  task?: PodcastTask;
}

const AudioPlayerDrawer: React.FC<AudioPlayerDrawerProps> = ({
  visible,
  onClose,
  task
}) => {
  return (
    <Drawer
      title="音频播放器"
      placement="bottom"
      height={280}
      styles={{ body: { padding: 0 } }}
      closeIcon={<CloseOutlined />}
      onClose={onClose}
      open={visible}
    >
      <div className="p-4">
        {task && (
          <AudioPlayer
            audioUrl={`/api/tasks/${task.id}/audio`}
            title={task.filename}
            autoPlay={true}
          />
        )}
      </div>
    </Drawer>
  );
};

export default AudioPlayerDrawer;