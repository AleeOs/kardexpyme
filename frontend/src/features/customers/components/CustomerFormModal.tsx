import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  customerSchema,
  normalizeColombianPhone,
  type CustomerFormValues,
} from '@/features/customers/schemas/customer.schema';
import { customerService } from '@/features/customers/services/customer.service';
import type { Customer } from '@/features/customers/types';
import { Button } from '@/shared/ui/Button';
import { Input } from '@/shared/ui/Input';
import { Modal } from '@/shared/ui/Modal';
import { Select } from '@/shared/ui/Select';

interface CustomerFormModalProps {
  isOpen: boolean;
  businessId: string;
  defaultCity: string;
  customerToEdit: Customer | null;
  onClose: () => void;
  onSaved: () => void;
}

export function CustomerFormModal({
  isOpen,
  businessId,
  defaultCity,
  customerToEdit,
  onClose,
  onSaved,
}: CustomerFormModalProps) {
  const [serverError, setServerError] = useState<string | null>(null);
  const isEditing = customerToEdit !== null;

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CustomerFormValues>({
    resolver: zodResolver(customerSchema),
  });

  const selectedDocType = watch('doc_type');

  useEffect(() => {
    if (selectedDocType && selectedDocType !== 'NIT') {
      setValue('dv', '');
    }
  }, [selectedDocType, setValue]);

  useEffect(() => {
    if (!isOpen) return;
    setServerError(null);
    if (customerToEdit) {
      reset({
        doc_type: customerToEdit.doc_type,
        doc_number: customerToEdit.doc_number,
        dv: customerToEdit.dv !== null ? String(customerToEdit.dv) : '',
        full_name: customerToEdit.full_name,
        phone: customerToEdit.phone ? customerToEdit.phone.replace(/^57/, '') : '',
        email: customerToEdit.email ?? '',
        city: customerToEdit.city ?? '',
      });
    } else {
      reset({
        doc_type: 'CC',
        doc_number: '',
        dv: '',
        full_name: '',
        phone: '',
        email: '',
        city: defaultCity,
      });
    }
  }, [isOpen, customerToEdit, defaultCity, reset]);

  const onSubmit = async (values: CustomerFormValues) => {
    setServerError(null);
    try {
      const payload = {
        doc_type: values.doc_type,
        doc_number: values.doc_number,
        dv: values.doc_type === 'NIT' && values.dv !== '' ? Number(values.dv) : null,
        full_name: values.full_name,
        phone: normalizeColombianPhone(values.phone),
        email: values.email || null,
        city: values.city || null,
      };
      if (customerToEdit) {
        await customerService.update(customerToEdit.id, payload);
      } else {
        await customerService.create(businessId, payload);
      }
      onSaved();
      onClose();
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'No se pudo guardar el cliente.');
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      title={isEditing ? 'Editar cliente' : 'Nuevo cliente'}
      subtitle="Identificacion colombiana (CC / NIT) y celular WhatsApp (+57)."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-3">
          <Select label="Tipo doc. *" error={errors.doc_type?.message} {...register('doc_type')}>
            <option value="CC">CC (Cedula)</option>
            <option value="NIT">NIT (Empresa / Comerciante)</option>
            <option value="CE">CE (Extranjeria)</option>
            <option value="PPT">PPT</option>
            <option value="PASAPORTE">Pasaporte</option>
          </Select>

          <Input
            label="Numero documento *"
            placeholder="1061700123"
            error={errors.doc_number?.message}
            {...register('doc_number')}
          />

          <Input
            label="DV (solo NIT)"
            placeholder="7"
            maxLength={1}
            disabled={selectedDocType !== 'NIT'}
            error={errors.dv?.message}
            {...register('dv')}
          />
        </div>

        <Input
          label="Nombre completo o Razon Social *"
          placeholder="Constructora El Roble S.A.S."
          error={errors.full_name?.message}
          {...register('full_name')}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Celular WhatsApp (10 digitos)"
            placeholder="3109876543"
            error={errors.phone?.message}
            {...register('phone')}
          />
          <Input
            label="Ciudad / Municipio"
            placeholder="Popayan"
            error={errors.city?.message}
            {...register('city')}
          />
        </div>

        <Input
          label="Correo electronico (opcional)"
          type="email"
          placeholder="compras@empresa.com"
          error={errors.email?.message}
          {...register('email')}
        />

        {serverError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {serverError}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" isLoading={isSubmitting}>
            {isEditing ? 'Guardar cambios' : 'Registrar cliente'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}