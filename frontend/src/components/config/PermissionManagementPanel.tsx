import React, { useState } from 'react';
import { Card, Table, Button, Space, Modal, Form, Input, Select, Tag, message, Popconfirm, Descriptions, Switch } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined, UserOutlined, KeyOutlined, SafetyOutlined } from '@ant-design/icons';
import { usePermissionStore } from '../../stores/permissionStore';
import { User, Role, Permission, UserRole, PermissionType, PERMISSION_CATEGORIES } from '../../types/permission';
import { usePermission } from '../../hooks/usePermission';

const { Option } = Select;
const { TextArea } = Input;

const PermissionManagementPanel: React.FC = () => {
  const {
    currentUser,
    roles,
    permissions,
    addRole,
    updateRole,
    deleteRole,
    addPermission,
    updatePermission,
    deletePermission
  } = usePermissionStore();

  const { hasPermission, isSystemAdmin } = usePermission();

  const [activeTab, setActiveTab] = useState<'users' | 'roles' | 'permissions'>('users');
  const [modalVisible, setModalVisible] = useState(false);
  const [modalType, setModalType] = useState<'role' | 'permission'>('role');
  const [editingItem, setEditingItem] = useState<Role | Permission | null>(null);
  const [form] = Form.useForm();

  // 权限检查
  const canManageRoles = hasPermission(PermissionType.USER_ROLE_EDIT);
  const canManagePermissions = isSystemAdmin();

  // 角色管理
  const handleAddRole = () => {
    setModalType('role');
    setEditingItem(null);
    form.resetFields();
    setModalVisible(true);
  };

  const handleEditRole = (role: Role) => {
    setModalType('role');
    setEditingItem(role);
    form.setFieldsValue({
      name: role.name,
      description: role.description,
      role: role.role,
      permissions: role.permissions
    });
    setModalVisible(true);
  };

  const handleDeleteRole = (roleId: string) => {
    if (roles.find(r => r.id === roleId)?.isSystem) {
      message.error('不能删除系统内置角色');
      return;
    }
    deleteRole(roleId);
    message.success('角色已删除');
  };

  // 权限管理
  const handleAddPermission = () => {
    setModalType('permission');
    setEditingItem(null);
    form.resetFields();
    setModalVisible(true);
  };

  const handleEditPermission = (permission: Permission) => {
    setModalType('permission');
    setEditingItem(permission);
    form.setFieldsValue({
      name: permission.name,
      description: permission.description,
      type: permission.type,
      category: permission.category
    });
    setModalVisible(true);
  };

  const handleDeletePermission = (permissionId: string) => {
    if (permissions.find(p => p.id === permissionId)?.isSystem) {
      message.error('不能删除系统内置权限');
      return;
    }
    deletePermission(permissionId);
    message.success('权限已删除');
  };

  // 模态框确认
  const handleModalOk = async () => {
    try {
      const values = await form.validateFields();
      
      if (modalType === 'role') {
        const roleData = {
          ...values,
          id: editingItem?.id || `role-${Date.now()}`,
          isSystem: false,
          isDefault: false,
          createdAt: editingItem?.createdAt || new Date().toISOString(),
          updatedAt: new Date().toISOString()
        } as Role;

        if (editingItem) {
          updateRole(editingItem.id, roleData);
          message.success('角色已更新');
        } else {
          addRole(roleData);
          message.success('角色已创建');
        }
      } else {
        const permissionData = {
          ...values,
          id: editingItem?.id || `perm-${Date.now()}`,
          isSystem: false,
          createdAt: editingItem?.createdAt || new Date().toISOString(),
          updatedAt: new Date().toISOString()
        } as Permission;

        if (editingItem) {
          updatePermission(editingItem.id, permissionData);
          message.success('权限已更新');
        } else {
          addPermission(permissionData);
          message.success('权限已创建');
        }
      }
      
      setModalVisible(false);
      form.resetFields();
    } catch (error) {
      message.error('请检查表单输入');
    }
  };

  const handleModalCancel = () => {
    setModalVisible(false);
    form.resetFields();
  };

  // 用户表格列
  const userColumns = [
    {
      title: '用户名',
      dataIndex: 'username',
      key: 'username',
      render: (text: string) => (
        <Space>
          <UserOutlined />
          <span>{text}</span>
        </Space>
      )
    },
    {
      title: '邮箱',
      dataIndex: 'email',
      key: 'email'
    },
    {
      title: '角色',
      dataIndex: 'role',
      key: 'role',
      render: (role: UserRole) => {
        const roleMap = {
          [UserRole.SUPER_ADMIN]: { color: 'red', text: '超级管理员' },
          [UserRole.ADMIN]: { color: 'orange', text: '管理员' },
          [UserRole.MODERATOR]: { color: 'blue', text: '审核员' },
          [UserRole.USER]: { color: 'green', text: '用户' },
          [UserRole.GUEST]: { color: 'default', text: '访客' }
        };
        const config = roleMap[role];
        return <Tag color={config.color}>{config.text}</Tag>;
      }
    },
    {
      title: '状态',
      dataIndex: 'isActive',
      key: 'isActive',
      render: (isActive: boolean) => (
        <Tag color={isActive ? 'green' : 'red'}>
          {isActive ? '活跃' : '禁用'}
        </Tag>
      )
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      render: (date: string) => new Date(date).toLocaleString()
    }
  ];

  // 角色表格列
  const roleColumns = [
    {
      title: '角色名称',
      dataIndex: 'name',
      key: 'name',
      render: (text: string, record: Role) => (
        <Space>
          <SafetyOutlined />
          <span>{text}</span>
          {record.isSystem && <Tag color="blue">系统</Tag>}
          {record.isDefault && <Tag color="green">默认</Tag>}
        </Space>
      )
    },
    {
      title: '角色标识',
      dataIndex: 'role',
      key: 'role',
      render: (role: UserRole) => role
    },
    {
      title: '描述',
      dataIndex: 'description',
      key: 'description'
    },
    {
      title: '权限数量',
      dataIndex: 'permissions',
      key: 'permissions',
      render: (permissions: PermissionType[]) => (
        <Tag color="blue">{permissions.length}</Tag>
      )
    },
    {
      title: '操作',
      key: 'action',
      render: (_: any, record: Role) => (
        <Space size="small">
          <Button
            type="text"
            icon={<EditOutlined />}
            onClick={() => handleEditRole(record)}
            disabled={!canManageRoles || record.isSystem}
          >
            编辑
          </Button>
          <Popconfirm
            title="确定要删除这个角色吗？"
            onConfirm={() => handleDeleteRole(record.id)}
            okText="确定"
            cancelText="取消"
            disabled={!canManageRoles || record.isSystem}
          >
            <Button
              type="text"
              danger
              icon={<DeleteOutlined />}
              disabled={!canManageRoles || record.isSystem}
            >
              删除
            </Button>
          </Popconfirm>
        </Space>
      )
    }
  ];

  // 权限表格列
  const permissionColumns = [
    {
      title: '权限名称',
      dataIndex: 'name',
      key: 'name',
      render: (text: string, record: Permission) => (
        <Space>
          <KeyOutlined />
          <span>{text}</span>
          {record.isSystem && <Tag color="blue">系统</Tag>}
        </Space>
      )
    },
    {
      title: '权限类型',
      dataIndex: 'type',
      key: 'type'
    },
    {
      title: '分类',
      dataIndex: 'category',
      key: 'category',
      render: (category: string) => {
        const categoryConfig = PERMISSION_CATEGORIES.find(c => c.key === category);
        return <Tag>{categoryConfig?.name || category}</Tag>;
      }
    },
    {
      title: '描述',
      dataIndex: 'description',
      key: 'description'
    },
    {
      title: '操作',
      key: 'action',
      render: (_: any, record: Permission) => (
        <Space size="small">
          <Button
            type="text"
            icon={<EditOutlined />}
            onClick={() => handleEditPermission(record)}
            disabled={!canManagePermissions || record.isSystem}
          >
            编辑
          </Button>
          <Popconfirm
            title="确定要删除这个权限吗？"
            onConfirm={() => handleDeletePermission(record.id)}
            okText="确定"
            cancelText="取消"
            disabled={!canManagePermissions || record.isSystem}
          >
            <Button
              type="text"
              danger
              icon={<DeleteOutlined />}
              disabled={!canManagePermissions || record.isSystem}
            >
              删除
            </Button>
          </Popconfirm>
        </Space>
      )
    }
  ];

  return (
    <div className="permission-management-panel">
      <Card className="shadow-sm">
        <Descriptions 
          bordered 
          column={{ xs: 1, sm: 1, md: 2, lg: 2, xl: 2 }}
          size="small"
        >
          <Descriptions.Item label="当前用户">
            <Space>
              <UserOutlined />
              {currentUser?.username}
            </Space>
          </Descriptions.Item>
          <Descriptions.Item label="用户角色">
            <Tag color="blue">{currentUser?.role}</Tag>
          </Descriptions.Item>
          <Descriptions.Item label="权限数量">
            <Tag color="green">{currentUser?.permissions.length}</Tag>
          </Descriptions.Item>
          <Descriptions.Item label="管理权限">
            <Space>
              <Switch checked={canManageRoles} disabled />
              <span>角色管理</span>
            </Space>
            <br />
            <Space>
              <Switch checked={canManagePermissions} disabled />
              <span>权限管理</span>
            </Space>
          </Descriptions.Item>
        </Descriptions>
      </Card>

      <Card className="mt-4 shadow-sm">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 gap-4">
          <Select
            value={activeTab}
            onChange={setActiveTab}
            style={{ width: '100%', maxWidth: 200 }}
            size="middle"
          >
            <Option value="users">用户管理</Option>
            <Option value="roles">角色管理</Option>
            <Option value="permissions">权限管理</Option>
          </Select>
          
          <Space>
            {activeTab === 'roles' && canManageRoles && (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={handleAddRole}
              >
                添加角色
              </Button>
            )}
            {activeTab === 'permissions' && canManagePermissions && (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={handleAddPermission}
              >
                添加权限
              </Button>
            )}
          </Space>
        </div>

        {activeTab === 'users' && (
          <Table
            columns={userColumns}
            dataSource={currentUser ? [currentUser] : []}
            rowKey="id"
            pagination={false}
            size="small"
            scroll={{ x: 'max-content' }}
          />
        )}

        {activeTab === 'roles' && (
          <Table
            columns={roleColumns}
            dataSource={roles}
            rowKey="id"
            pagination={{
              pageSize: 10,
              showSizeChanger: true,
              showTotal: (total) => `共 ${total} 条记录`,
              size: 'small',
              responsive: true
            }}
            size="small"
            scroll={{ x: 'max-content' }}
          />
        )}

        {activeTab === 'permissions' && (
          <Table
            columns={permissionColumns}
            dataSource={permissions}
            rowKey="id"
            pagination={{
              pageSize: 10,
              showSizeChanger: true,
              showTotal: (total) => `共 ${total} 条记录`,
              size: 'small',
              responsive: true
            }}
            size="small"
            scroll={{ x: 'max-content' }}
          />
        )}
      </Card>

      <Modal
        title={modalType === 'role' ? (editingItem ? '编辑角色' : '添加角色') : (editingItem ? '编辑权限' : '添加权限')}
        open={modalVisible}
        onOk={handleModalOk}
        onCancel={handleModalCancel}
        width={'90%'}
        style={{ maxWidth: 600 }}
        bodyStyle={{ maxHeight: '70vh', overflowY: 'auto' }}
      >
        <Form
          form={form}
          layout="vertical"
        >
          {modalType === 'role' ? (
            <>
              <Form.Item
                name="name"
                label="角色名称"
                rules={[{ required: true, message: '请输入角色名称' }]}
              >
                <Input placeholder="请输入角色名称" />
              </Form.Item>
              <Form.Item
                name="role"
                label="角色标识"
                rules={[{ required: true, message: '请选择角色标识' }]}
              >
                <Select placeholder="请选择角色标识">
                  <Option value={UserRole.ADMIN}>管理员</Option>
                  <Option value={UserRole.MODERATOR}>审核员</Option>
                  <Option value={UserRole.USER}>用户</Option>
                  <Option value={UserRole.GUEST}>访客</Option>
                </Select>
              </Form.Item>
              <Form.Item
                name="description"
                label="描述"
              >
                <TextArea rows={3} placeholder="请输入角色描述" />
              </Form.Item>
              <Form.Item
                name="permissions"
                label="权限"
                rules={[{ required: true, message: '请选择权限' }]}
              >
                <Select
                  mode="multiple"
                  placeholder="请选择权限"
                  style={{ width: '100%' }}
                >
                  {permissions.map(permission => (
                    <Option key={permission.type} value={permission.type}>
                      {permission.name}
                    </Option>
                  ))}
                </Select>
              </Form.Item>
            </>
          ) : (
            <>
              <Form.Item
                name="name"
                label="权限名称"
                rules={[{ required: true, message: '请输入权限名称' }]}
              >
                <Input placeholder="请输入权限名称" />
              </Form.Item>
              <Form.Item
                name="type"
                label="权限类型"
                rules={[{ required: true, message: '请输入权限类型' }]}
              >
                <Input placeholder="请输入权限类型" />
              </Form.Item>
              <Form.Item
                name="category"
                label="分类"
                rules={[{ required: true, message: '请选择分类' }]}
              >
                <Select placeholder="请选择分类">
                  {PERMISSION_CATEGORIES.map(category => (
                    <Option key={category.key} value={category.key}>
                      {category.name}
                    </Option>
                  ))}
                </Select>
              </Form.Item>
              <Form.Item
                name="description"
                label="描述"
              >
                <TextArea rows={3} placeholder="请输入权限描述" />
              </Form.Item>
            </>
          )}
        </Form>
      </Modal>
    </div>
  );
};

export default PermissionManagementPanel;